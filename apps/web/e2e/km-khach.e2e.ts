// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 09:55 PM Johnny Chu - Chu Hoàng Anh] L1-KM-KHACH — E2E khuyến mại theo nguồn bán và chương trình bắt buộc thông tin khách, trên API + PostgreSQL thật.
import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import { query, salesOf } from './csdl';
import { HANG_RIENG, client, confirm, dialog, itemId, open, receipt, scan } from './mau';

const total = (p: Page) => p.getByTestId('total');
const table = (p: Page) => p.getByTestId('promo-table');
const nhac = (p: Page) => p.getByTestId('need-customer');
const o = (p: Page) => p.getByRole('combobox', { name: 'Khách hàng' });
const hop = (p: Page) => dialog(p).filter({ has: p.getByTestId('customer-form') });
const nguon = (p: Page) => p.getByLabel('Nguồn bán');
const choSua = (on: boolean) => query(`UPDATE tenants SET settings = jsonb_set(settings, '{kiot,customer_edit}', $1::jsonb)`, [on ? '"on"' : '"off"']);
/** Bấm thanh toán, xem xong bảng khuyến mại. */
const xem = async (p: Page, key: string) => { await p.keyboard.press(key); await dialog(p).getByRole('button', { name: 'Tiến hành thanh toán' }).click(); await expect(table(p)).toHaveCount(0); };
const thu = async (p: Page) => { await expect(confirm(p)).toBeEnabled(); await p.keyboard.press('Enter'); await expect(receipt(p)).toBeVisible(); };
let xong: (() => Promise<unknown>)[] = [];
async function giam(request: APIRequestContext, code: string, name: string, sku: string, options: object) {
  const post = await client(request), item_id = await itemId(sku);
  const p = await post('/api/v1/kiot/khuyen-mai', { code, name, kind: 'percent', rules: [{ type: 'percent', item_id, pct: '10' }], active: true, allow_stack: false, options });
  xong.push(() => post(`/api/v1/kiot/khuyen-mai/${p.id}/luu-tru`, {}));
}
test.afterEach(async () => { for (const f of xong) await f(); xong = []; });

test('chương trình cho kênh online: đổi nguồn bán thì báo giá lại, đơn chốt đúng giá của nguồn đang chọn', async ({ page, request }) => {
  await giam(request, 'KENH10', 'Bán online giảm 10%', HANG_RIENG.KMKENH.sku, { channel_kinds: ['online'] });
  await open(page, 'KMKENH');
  await scan(page, HANG_RIENG.KMKENH.barcode);
  await expect(total(page)).toHaveText('100.000');
  await nguon(page).selectOption('ZALO');
  await expect(total(page)).toHaveText('90.000');
  await nguon(page).selectOption('GAN_SHOP');
  await expect(total(page)).toHaveText('100.000');
  await nguon(page).selectOption('ZALO');
  await expect(total(page)).toHaveText('90.000');
  await xem(page, 'F7');
  await thu(page);
  expect(await query("SELECT s.source_code AS nguon, s.total::int AS total FROM kiot_sale s JOIN kiot_quay q ON q.id = s.quay_id WHERE q.code = 'KMKENH'")).toEqual([{ nguon: 'ZALO', total: 90000 }]);
  await page.keyboard.press('Enter');

  // nguồn đang chọn bị ngừng dùng lúc báo giá: chuyển sang nguồn đầu, báo rõ vì giá đổi theo
  await nguon(page).selectOption('ZALO');
  for (const [i, [code, name, on]] of ([['GAN_SHOP', 'Gần shop', true], ['ZALO', 'Zalo', false]] as const).entries())
    await query(`INSERT INTO kiot_nguon_ban (tenant_id, code, name, kind, sort_order, active, created_by, updated_by) VALUES (9001, $1, $2, $3, $4, $5, 'e2e', 'e2e')`, [code, name, i ? 'online' : 'offline', i, on]);
  xong.push(() => query('DELETE FROM kiot_nguon_ban WHERE tenant_id = 9001'));
  await scan(page, HANG_RIENG.KMKENH.barcode);
  await expect(page.getByRole('alert').filter({ hasText: 'Nguồn bán "Zalo" đã ngừng dùng. Hoá đơn chuyển sang "Gần shop"' })).toBeVisible();
  await expect(nguon(page)).toHaveValue('GAN_SHOP');
  await expect(total(page)).toHaveText('100.000');
});

test('chương trình bắt buộc thông tin khách: chưa đủ thì không mở thanh toán và đưa con trỏ về ô khách; bấm bổ sung là tới đúng ô thiếu, lưu xong tính lại và bán được', async ({ page, request }) => {
  await choSua(true);
  xong.push(() => choSua(false));
  await giam(request, 'KHACH10', 'Khách thân giảm 10%', HANG_RIENG.KMKHACH.sku, { require_customer: ['phone', 'address', 'birthday'] });
  await (await client(request))('/api/v1/catalog/partner', { code: 'KH-KMK', name: 'Chị Năm Khuyến', phone: '0955000001', kind: 'customer' });
  await open(page, 'KMKHACH');
  await scan(page, HANG_RIENG.KMKHACH.barcode);
  await expect(nhac(page)).toContainText('Khách thân giảm 10% cần SĐT, Địa chỉ, Ngày sinh');
  await xem(page, 'F7');
  await expect(o(page)).toBeFocused();
  await expect(dialog(page)).toHaveCount(0);

  // khách đã lưu, thiếu hai ô
  await o(page).fill('0955000001');
  await page.getByRole('option', { name: /Chị Năm Khuyến/ }).click();
  await expect(nhac(page)).toContainText('Khách thân giảm 10% cần Địa chỉ, Ngày sinh');
  await page.keyboard.press('F9'); // chuyển khoản: cũng không lập đơn chờ
  await expect(o(page)).toBeFocused();
  expect(await salesOf('KMKHACH')).toHaveLength(0);
  await nhac(page).getByRole('button', { name: 'Bổ sung thông tin khách' }).click();
  await expect(hop(page).getByLabel('Địa chỉ')).toBeFocused();
  await expect(hop(page)).toContainText('Ngày sinhcần cho khuyến mãi');
  await hop(page).getByLabel('Địa chỉ').fill('3 Hàng Mẫu');
  await hop(page).getByRole('button', { name: 'Lưu', exact: true }).click();
  await expect(nhac(page)).toContainText('Khách thân giảm 10% cần Ngày sinh'); // còn thiếu thì nhắc tiếp đúng ô còn thiếu
  await nhac(page).getByRole('button', { name: 'Bổ sung thông tin khách' }).click();
  await hop(page).getByLabel('Ngày sinh').fill('1990-05-06');
  await hop(page).getByRole('button', { name: 'Lưu', exact: true }).click();
  await expect(nhac(page)).toHaveCount(0);
  await page.keyboard.press('F7');
  await thu(page);
  expect((await salesOf('KMKHACH')).map((x) => Number(x.total))).toEqual([90000]);
  await page.keyboard.press('Enter');

  // khách vừa gõ SĐT, chưa lưu: hộp Thêm khách điền sẵn tên và SĐT
  await scan(page, HANG_RIENG.KMKHACH.barcode);
  await o(page).fill('0955000002');
  await page.getByRole('button', { name: '+ Tạo khách' }).click();
  await page.getByLabel(/tên khách mới$/).fill('Anh Sáu Mới');
  await page.getByRole('button', { name: 'Dùng khách mới' }).click();
  await expect(nhac(page)).toContainText('cần Địa chỉ, Ngày sinh');
  await nhac(page).getByRole('button', { name: 'Bổ sung thông tin khách' }).click();
  await expect(hop(page).getByLabel('Số điện thoại *')).toHaveValue('0955000002');
  await expect(hop(page).getByLabel('Tên khách *')).toHaveValue('Anh Sáu Mới');
  await hop(page).getByLabel('Địa chỉ').fill('4 Hàng Mẫu');
  await hop(page).getByLabel('Ngày sinh').fill('1991-07-08');
  await hop(page).getByRole('button', { name: 'Lưu khách' }).click();
  await expect(nhac(page)).toHaveCount(0);
  await xem(page, 'F7');
  await thu(page);
  expect(await query("SELECT address, to_char(birthday, 'YYYY-MM-DD') AS sinh FROM kiot_khach WHERE code IN ('KH-KMK', '0955000002') ORDER BY birthday")).toEqual([{ address: '3 Hàng Mẫu', sinh: '1990-05-06' }, { address: '4 Hàng Mẫu', sinh: '1991-07-08' }]);
});

test('cửa hàng không cho sửa khách ở quầy: chỉ còn chọn khách khác hoặc bỏ chương trình; bỏ thì bán giá thường', async ({ page, request }) => {
  await giam(request, 'MST10', 'Khách công ty giảm 10%', HANG_RIENG.KMKHOA.sku, { require_customer: ['tax_code', 'email'] });
  await (await client(request))('/api/v1/catalog/partner', { code: 'KH-KMO', name: 'Chị Bảy Khoá', phone: '0955000003', kind: 'customer' });
  await open(page, 'KMKHOA');
  await scan(page, HANG_RIENG.KMKHOA.barcode);
  await o(page).fill('0955000003');
  await page.getByRole('option', { name: /Chị Bảy Khoá/ }).click();
  await expect(nhac(page)).toContainText('Khách công ty giảm 10% cần MST, Email');
  await expect(nhac(page).getByRole('button', { name: 'Bổ sung thông tin khách' })).toHaveCount(0);
  await nhac(page).getByRole('button', { name: 'Chọn khách khác' }).click();
  await expect(o(page)).toBeFocused();
  await expect(o(page)).toHaveValue('');
  await page.getByRole('button', { name: /^Khuyến mãi \(/ }).click();
  await page.getByRole('checkbox', { name: /Khách công ty giảm 10%/ }).click();
  await expect(nhac(page)).toHaveCount(0);
  await expect(total(page)).toHaveText('100.000');
  await xem(page, 'F7');
  await thu(page);
  expect((await salesOf('KMKHOA')).map((x) => Number(x.total))).toEqual([100000]);
});
