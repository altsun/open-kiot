// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 12:39 AM Johnny Chu - Chu Hoàng Anh] L2-DHQL — E2E màn Đơn hàng phần quản lý: lọc nguồn bán, cột +Z và nguồn bán, thu nợ vào cột đã thu, xuất .xlsx đúng dòng đang lọc, câu báo bị cắt, nút hoá đơn của đơn, Kế toán phát hành thì không có nút. API + PostgreSQL thật; nhà cung cấp hoá đơn giả lập.
import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import { readBook } from '../src/model/stock/workbook';
import { query } from './csdl';
import { HANG, KHACH, client, dialog, itemId, open } from './mau';

const issuer = (v: string) => query(`UPDATE tenants SET settings = jsonb_set(settings, '{kiot,einvoice_issuer}', to_jsonb($1::text)) WHERE code = 'e2e'`, [v]);
const line = (p: Page, no: string) => p.locator('.ks-orders tbody tr').filter({ hasText: no });
const cell = (p: Page, no: string, header: string) => line(p, no).locator(`td[data-l="${header}"]`);
/** Hộp hoá đơn nằm trong hộp chi tiết đơn. */
const hoaDon = (p: Page) => dialog(p).filter({ has: p.getByTestId('einvoice') }).last();
const close = (p: Page) => dialog(p).getByRole('button', { name: 'Đóng', exact: true }).last().click();
const exported = async (p: Page) => {
  const wait = p.waitForEvent('download');
  await p.getByRole('button', { name: 'Xuất Excel' }).click();
  const file = await wait;
  return { name: file.suggestedFilename(), rows: await readBook(new Uint8Array(await readFile((await file.path())!))) };
};
type Sale = { sale_id: string; sale_no: string };
let zalo: Sale, z: Sale, owed: Sale;

test.beforeAll(async ({ request }) => {
  const post = await client(request), [khan, sua, mu] = await Promise.all([HANG.khan, HANG.sua, HANG.mu].map((x) => itemId(x.sku)));
  const sell = async (lines: object[], rest: object) => await post('/api/v1/kiot/ban-hang', { quay: 'DHQL', lines, ...rest }) as unknown as Sale;
  zalo = await sell([{ line_key: 'a', item_id: khan, unit: 'Gói', qty: '2' }], { payments: [{ method: 'TM', amount: '70000' }], source: 'ZALO' });
  z = await sell([{ line_key: 'a', item_id: khan, unit: 'Gói', qty: '1' }, { line_key: 'q', item_id: mu, qty: '1', is_gift: true, manual_reason: 'khách quen' }], { payments: [{ method: 'TM', amount: '35000' }] });
  await post(`/api/v1/kiot/ban-hang/${encodeURIComponent(z.sale_id)}/dong/q/bill-z`, {});
  owed = await sell([{ line_key: 'a', item_id: sua, unit: 'Lon', qty: '1' }], { payments: [{ method: 'TM', amount: '130000' }], debt: '300000', partner_code: KHACH.code });
  await post('/api/v1/kiot/thu-no', { quay: 'DHQL', partner_code: KHACH.code, sale_id: owed.sale_id, payments: [{ method: 'TM', amount: '100000' }] });
});
test.afterAll(async () => {
  await issuer('none');
  await query(`UPDATE kiot_sale SET business_date = business_date - 60 WHERE quay_id = (SELECT id FROM kiot_quay WHERE code = 'DHQL')`); // màn Gửi thuế đếm mọi quầy trong ngày
});

test('nguồn bán, +Z, thu nợ vào cột đã thu; Excel đúng dòng đang lọc và dòng tổng; không có dòng thì báo', async ({ page }) => {
  await open(page, 'DHQL');
  await page.getByRole('link', { name: 'Đơn hàng' }).click();
  await expect(cell(page, z.sale_no, 'Mã đơn')).toHaveText(`${z.sale_no} +Z`);
  await expect(cell(page, zalo.sale_no, 'Nguồn bán')).toHaveText('Zalo');
  await expect(cell(page, owed.sale_no, 'Đã thu')).toHaveText('230.000');
  await expect(cell(page, owed.sale_no, 'Nợ')).toHaveText('200.000');
  // lọc cột rồi xuất: chỉ dòng đang thấy, dòng tổng cộng đúng các dòng đó
  await page.locator('.ks-orders .bz-grid-filter input').nth(2).fill('khách lẻ');
  await expect(page.getByTestId('orders-total')).toHaveText('105.000');
  const all = await exported(page);
  expect(all.name).toMatch(/^don-hang-\d{4}-\d\d-\d\d-\d{4}-\d\d-\d\d-\d{8}-\d{4}\.xlsx$/);
  expect(all.rows.slice(1, -1).map((r) => [r[1], r[5], r[6], r[7]])).toEqual([[`${z.sale_no} +Z`, '35000', '35000', '0'], [zalo.sale_no, '70000', '70000', '0']]);
  expect(all.rows.at(-1)!.slice(1, 9)).toEqual(['Tổng 2 đơn', '', '', '', '105000', '105000', '0', '4']);
  await page.locator('.ks-orders .bz-grid-filter input').nth(2).fill('không ai');
  await expect(page.locator('.ks-orders')).toContainText('Không có đơn khớp bộ lọc cột.');
  await page.getByRole('button', { name: 'Xuất Excel' }).click();
  await expect(page.getByRole('alert')).toContainText('Không có đơn nào để xuất.');
  await page.locator('.ks-orders .bz-grid-filter input').nth(2).fill('');
  // lọc theo nguồn: máy chủ lọc
  const source = page.locator('.ks-filters').getByLabel('Nguồn bán');
  await source.selectOption({ label: 'Zalo' });
  await expect(page.locator('.ks-orders')).toContainText('1 đơn');
  await expect(line(page, zalo.sale_no)).toBeVisible();
  await expect(line(page, owed.sale_no)).toHaveCount(0);
  expect((await exported(page)).rows).toHaveLength(3);
});

test('lọc được theo từng cột: mã đơn, khách, SĐT, tổng tiền, số món, ngày tạo, nhân viên, nguồn bán; thanh toán chọn đúng giá trị', async ({ page }) => {
  await open(page, 'DHQL');
  await page.getByRole('link', { name: 'Đơn hàng' }).click();
  await expect(page.locator('.ks-orders')).toContainText('3 đơn');
  const [m] = await query(`SELECT created_by_name AS nv, to_char(created_at AT TIME ZONE 'Asia/Ho_Chi_Minh', 'DD/MM/YYYY') AS ngay FROM kiot_sale WHERE doc_ref = $1`, [zalo.sale_id]);
  const filters = [['Mã đơn', zalo.sale_no, 1], ['Khách hàng', 'chi hoa', 1], ['SĐT', KHACH.phone, 1], ['Tổng tiền', '<=70000', 2], ['Số món', '=2', 2], ['Ngày tạo', String(m!.ngay), 3], ['Ngày tạo', '31/12/1999', 0], ['Nhân viên', String(m!.nv), 3], ['Nhân viên', 'không ai', 0], ['Nguồn bán', 'zalo', 1]] as const;
  for (const [column, text, n] of filters) {
    const box = page.getByLabel(`Lọc: ${column}`, { exact: true });
    await box.fill(text);
    if (n) await expect(page.locator('.ks-orders'), `${column} ${text}`).toContainText(`${n} đơn`); else await expect(page.locator('.ks-orders')).toContainText('Không có đơn khớp bộ lọc cột.');
    await box.fill('');
  }
  // "Tiền mặt" không kéo theo đơn "Tiền mặt + Ghi nợ"
  await page.getByRole('button', { name: 'Lọc nhanh theo giá trị: Thanh toán' }).click();
  const pick = page.getByRole('dialog').filter({ hasText: 'Tiền mặt' });
  await pick.locator('.bz-all input').uncheck();
  await pick.locator('.bz-grid-picker-list label').filter({ hasText: /^\s*Tiền mặt\s*\d+$/ }).getByRole('checkbox').check();
  await pick.locator('.bz-grid-btn-primary').click();
  await expect(page.getByTestId('orders-total')).toHaveText('105.000');
});

test('quá nhiều đơn: báo tổng số đơn và số đã tải', async ({ page }) => {
  // dữ liệu thật của máy chủ, chỉ sửa con trỏ và tổng số để giả một khoảng ngày rất nhiều đơn
  await page.route(/\/api\/v1\/kiot\/ban-hang\?/, async (route) => {
    const url = new URL(route.request().url()), n = Number(url.searchParams.get('cursor') ?? 0) + 1;
    url.searchParams.delete('cursor');
    const r = await route.fetch({ url: url.href }), body = await r.json();
    await route.fulfill({ response: r, json: { ...body, data: { ...body.data, items: body.data.items.slice(0, 1).map((x: Sale) => ({ ...x, sale_id: `${x.sale_id}-${n}` })), next_cursor: String(n), total: 6123 } } });
  });
  await open(page, 'DHQL');
  await page.getByRole('link', { name: 'Đơn hàng' }).click();
  await expect(page.getByRole('alert')).toContainText('Khoảng ngày có 6123 đơn, mới tải 25 đơn gần nhất.');
});

test('hoá đơn từ chi tiết đơn: gửi, người mua sai thì sửa ngay trong hộp, xong có dấu; Kế toán phát hành thì không có nút', async ({ page }) => {
  await issuer('kiot');
  await open(page, 'DHQL');
  await page.goto(`/#/don-hang/${encodeURIComponent(zalo.sale_id)}`);
  await dialog(page).getByRole('button', { name: 'Hoá đơn điện tử', exact: true }).click();
  const box = page.getByTestId('einvoice'), send = hoaDon(page).getByRole('button', { name: 'Gửi thuế', exact: true });
  await box.getByLabel('Mã số thuế / căn cước').fill('0000000000');
  await box.getByLabel('Tên người mua').fill('Công ty Mẫu');
  await box.getByLabel('Địa chỉ').fill('1 phố Mẫu');
  await send.click();
  await expect(box).toContainText('Thông tin người mua hoặc mã số thuế chưa đúng', { timeout: 15_000 });
  await expect(box.getByLabel('Địa chỉ')).toHaveValue('1 phố Mẫu');
  await hoaDon(page).getByRole('button', { name: 'Đóng', exact: true }).last().click();
  await dialog(page).getByRole('button', { name: 'Gửi lại hoá đơn' }).click();
  await box.getByLabel('Mã số thuế / căn cước').fill('0101243150');
  await send.click();
  await expect(box).toHaveAttribute('data-state', 'done', { timeout: 15_000 });
  await hoaDon(page).getByRole('button', { name: 'Đóng', exact: true }).last().click();
  await expect(dialog(page)).toContainText('Đã lên thuế · GIALAP');
  await expect(dialog(page).getByRole('button', { name: /Hoá đơn điện tử|Gửi lại/ })).toHaveCount(0);
  await dialog(page).getByRole('button', { name: 'Xem hoá đơn' }).click();
  await expect(page.getByTestId('einvoice-no')).toContainText('GIALAP');
  await issuer('accounting');
  await page.goto(`/#/don-hang/${encodeURIComponent(owed.sale_id)}`);
  await page.reload();
  await expect(dialog(page).getByRole('button', { name: 'Hoàn hàng' })).toBeVisible();
  await page.waitForLoadState('networkidle');
  await expect(dialog(page).getByRole('button', { name: /hoá đơn/i })).toHaveCount(0);
});
