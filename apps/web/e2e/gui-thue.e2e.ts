// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 05:31 PM Johnny Chu - Chu Hoàng Anh] P5-HDDT-MAN — E2E màn Gửi thuế trên API + PostgreSQL thật. Nhà cung cấp hoá đơn là GIẢ LẬP.
import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import { query } from './csdl';
import { client, dialog, HANG, itemId, open } from './mau';

const noi = (issuer: string) => query(`UPDATE tenants SET settings = jsonb_set(settings, '{kiot,einvoice_issuer}', to_jsonb($1::text)) WHERE code = 'e2e'`, [issuer]);
const box = (p: Page) => p.getByTestId('einvoice');
const chip = (p: Page, name: RegExp) => p.getByRole('group', { name: 'Trạng thái' }).getByRole('button', { name });
let sale = { sale_id: '', sale_no: '' };

test.beforeAll(async ({ request }) => {
  await noi('kiot');
  const post = await client(request);
  const lines = [{ line_key: '1', item_id: await itemId(HANG.ao.sku), qty: '1' }, { line_key: '2', item_id: await itemId(HANG.mu.sku), qty: '1', is_gift: true, manual_reason: 'Khách quen' }];
  sale = await post('/api/v1/kiot/ban-hang', { quay: 'THUE', lines, payments: [{ method: 'TM', amount: '100000' }] }) as unknown as typeof sale;
});
test.afterAll(() => noi('none'));

test('gửi thuế một đơn: thiếu địa chỉ thì chỉ đúng ô, nhà cung cấp từ chối thì sửa lại được, xong có số, tải lại vẫn đúng đơn', async ({ page }) => {
  await open(page, 'THUE');
  await page.getByRole('link', { name: 'Gửi thuế' }).click();
  await page.getByText(sale.sale_no, { exact: true }).click();
  await expect(box(page)).toHaveAttribute('data-state', 'none');
  await expect(page.getByTestId('einvoice-total')).toContainText('100.000');
  await expect(box(page).getByLabel(`Gửi thuế ${HANG.ao.name}`)).toBeDisabled();
  await box(page).getByLabel(`Gửi thuế ${HANG.mu.name}`).uncheck();
  await box(page).getByLabel('Mã số thuế / căn cước').fill('0000000000');
  await box(page).getByLabel('Tên người mua').fill('Công ty Mẫu');
  const send = dialog(page).getByRole('button', { name: 'Gửi thuế', exact: true }), truoc = page.getByTestId('einvoice-preview');
  await box(page).getByLabel('Số điện thoại').fill('0900000001');
  for (const chu of ['Công ty Mẫu', '0000000000', '0900000001', HANG.ao.name]) await expect(truoc).toContainText(chu); // [2026-12-28 12:44 AM Johnny Chu - Chu Hoàng Anh] P5-QUET
  await expect(truoc).not.toContainText(HANG.mu.name);
  await expect(truoc.getByRole('row')).toContainText([HANG.ao.name, /Tiền hàng chưa thuế[\s\S]*92\.593/, /Thuế GTGT[\s\S]*7\.407/, /Tổng thanh toán[\s\S]*100\.000/]);
  await send.click();
  await expect(box(page).getByLabel('Địa chỉ')).toBeFocused();
  await expect(box(page).getByRole('alert')).toContainText('phải nhập địa chỉ');
  await box(page).getByLabel('Địa chỉ').fill('1 phố Mẫu');
  await send.click();
  await expect(box(page)).toHaveAttribute('data-state', 'issue_error', { timeout: 15_000 });
  await expect(box(page)).toContainText('Thông tin người mua hoặc mã số thuế chưa đúng');
  await expect(box(page).getByLabel('Địa chỉ')).toHaveValue('1 phố Mẫu');
  await box(page).getByLabel('Mã số thuế / căn cước').fill('0101243150');
  await send.click();
  await expect(box(page)).toHaveAttribute('data-state', 'done', { timeout: 15_000 });
  await expect(truoc).toHaveCount(0);
  await expect(page.getByTestId('einvoice-no')).toContainText('GIALAP');
  await expect(box(page)).toContainText('Nhà cung cấp giả lập');
  await page.reload();
  await expect(box(page)).toHaveAttribute('data-state', 'done');
  await expect(send).toHaveCount(0);
  await expect(box(page).getByLabel(`Gửi thuế ${HANG.mu.name}`)).not.toBeChecked();
  await dialog(page).getByRole('button', { name: 'Nhật ký' }).click();
  await expect(page.getByRole('list', { name: 'Nhật ký' }).getByRole('listitem')).toHaveCount(5);
  const [r] = await query(`SELECT e.state, jsonb_array_length(e.lines) AS n, e.buyer->>'tax_code' AS mst FROM kiot_einvoice e JOIN kiot_sale s ON s.id = e.sale_id WHERE s.doc_ref = $1`, [sale.sale_id]);
  expect(r).toEqual({ state: 'done', n: 1, mst: '0101243150' });
});

test('dải tổng lọc danh sách, xuất Excel đúng dòng đang lọc; Kế toán phát hành thì máy bán không có màn này', async ({ page }) => {
  await open(page, 'THUE');
  await page.goto('/#/gui-thue');
  // [2026-12-28 09:59 PM Johnny Chu - Chu Hoàng Anh] TICH-HOP-12 — ca khác (bao-zalo) cũng để lại hoá đơn đã gửi: lấy số trên thẻ, rồi đòi dòng cộng và Excel khớp đúng số đó
  await expect(chip(page, /^Đã gửi [1-9]\d*$/)).toBeVisible();
  const n = Number((await chip(page, /^Đã gửi/).innerText()).match(/\d+/)![0]);
  await chip(page, /^Đã gửi/).click();
  await expect(chip(page, new RegExp(`^Đã gửi ${n}$`))).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.ks-orders')).toContainText(`${n} đơn`);
  await expect(page.getByText(sale.sale_no, { exact: true })).toBeVisible();
  const wait = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Xuất Excel' }).click();
  const text = await readFile((await (await wait).path())!, 'utf8');
  expect(text).toContain(sale.sale_no);
  expect(text.match(/<tr>/g)).toHaveLength(n + 1); // dòng tiêu đề và mỗi đơn một dòng
  await chip(page, /^Lỗi 0$/).click();
  await expect(page.getByText('Không có đơn nào trong bộ lọc.')).toBeVisible();
  await noi('accounting');
  await page.getByRole('button', { name: 'Làm mới' }).click();
  const muc = page.getByRole('link', { name: 'Gửi thuế', exact: true });
  await expect(page).toHaveURL(/#\/ban-hang$/);
  await expect(page.getByRole('combobox', { name: 'Tìm sản phẩm' })).toBeVisible();
  await expect(muc).toHaveCount(0);
  await page.goto(`/#/gui-thue?don=${encodeURIComponent(sale.sale_id)}`); // địa chỉ cũ đã lưu
  await page.reload();
  await expect(page).toHaveURL(/#\/ban-hang$/);
  await expect(page.getByRole('link', { name: 'Đơn hàng' })).toBeVisible();
  await expect(muc).toHaveCount(0);
});
