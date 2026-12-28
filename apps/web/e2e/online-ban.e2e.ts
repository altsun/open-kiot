// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 10:11 AM Johnny Chu - Chu Hoàng Anh] L2-ONLINE-BAN — E2E Hoàn tất, Thu tiền: đơn online thành hoá đơn điền sẵn ở màn bán, trên API + PostgreSQL thật. Đơn do bài tự ghi vào CSDL thử, không nối bot thật.
import { expect, test, type Page } from '@playwright/test';
import { query, salesOf } from './csdl';
import { client, confirm, HANG, itemId, loseReplies, open, receipt, row, scan, spy } from './mau';

type Q = 'OLTHU' | 'OLNHIEU' | 'OLMAT' | 'OLHAI' | 'OLSHIP';
test.beforeAll(async () => { await query("UPDATE kiot_quay SET chi_nhanh = 'CN-' || code WHERE tenant_id = 9001 AND code IN ('OLTHU', 'OLNHIEU', 'OLMAT', 'OLHAI', 'OLSHIP')"); });
const don = async (quay: Q, code: string, x: { name?: string; ship?: number; skus?: string[]; notice?: object } = {}) => String((await query(`INSERT INTO kiot_online_order (tenant_id, code, chi_nhanh, source, customer_name, phone, address, ship_fee, lines, status, payment_notice, created_by)
  VALUES (9001, $1, $2, 'FB', $3, '091200000' || right($1, 1), '12 Lê Lợi', $4, $5::jsonb, 'shipping', $6::jsonb, 'bot') RETURNING id::text`,
[code, `CN-${quay}`, x.name ?? 'Chị Mai', x.ship ?? 0, JSON.stringify((x.skus ?? [HANG.khan.sku]).map((sku) => ({ sku, name: sku, unit: 'Gói', qty: '2', price: '30000' }))), x.notice ? JSON.stringify(x.notice) : null]))[0]!.id);
const trang = async (id: string) => (await query('SELECT o.status, s.sale_no FROM kiot_online_order o LEFT JOIN kiot_sale s ON s.id = o.sale_id WHERE o.id = $1', [id]))[0]!;
const hoanTat = async (p: Page, code: string) => { await p.goto('/#/don-online'); await p.getByTestId(`ol-${code}`).getByRole('button', { name: 'Hoàn tất – Thu tiền' }).click(); };
const dai = (p: Page) => p.getByTestId('online-bill');
const traTien = async (p: Page) => { await p.keyboard.press('F7'); await expect(confirm(p)).toBeEnabled(); await p.keyboard.press('Enter'); };

test('Hoàn tất: hoá đơn có đủ hàng, khách, kênh, lời nhắc; thu tiền xong thì đơn online hoàn tất', async ({ page }) => {
  const id = await don('OLTHU', 'OLB1', { name: ' ', ship: 30000, skus: [HANG.khan.sku, 'KHONG-CO'], notice: { amount: '100000', reference: 'FT42', method: '', note: '', file_id: null, at: '2026-12-27T01:00:00Z' } });
  await open(page, 'OLTHU');
  const sent = spy(page);
  await hoanTat(page, 'OLB1');
  await expect(dai(page)).toContainText('Đơn online OLB1');
  await expect(dai(page)).toContainText('chưa đưa vào hoá đơn: KHONG-CO');
  await expect(dai(page)).toContainText('100.000'); await expect(dai(page)).toContainText('FT42'); await expect(dai(page)).toContainText('30.000');
  await expect(row(page, HANG.khan.name)).toHaveCount(1);
  await expect(page.getByTestId('total')).toContainText('70.000');
  await expect(page.getByLabel('Tên KH')).toHaveValue('Khách online');
  await expect(page.getByLabel('Ghi chú tổng')).toHaveValue('Đơn online OLB1 · Giao: 12 Lê Lợi');
  const kenh = page.getByRole('combobox', { name: 'Nguồn bán' });
  await expect(kenh).toBeDisabled();
  await expect(kenh.locator('option:checked')).toHaveText(/Facebook/);
  await page.reload(); // giỏ lưu trên máy: tải lại vẫn còn đơn online
  await expect(dai(page)).toContainText('FT42');
  await expect(page.getByTestId('total')).toContainText('70.000');
  expect((await trang(id)).status).toBe('shipping');
  await traTien(page);
  await expect(receipt(page)).toBeVisible();
  expect(JSON.parse(sent[0]!.body)).toMatchObject({ online_id: id, source: expect.stringContaining('FACEBOOK'), partner_name: 'Khách online' });
  const x = await trang(id);
  expect(x.status).toBe('done'); expect(x.sale_no).toBeTruthy();
  await page.keyboard.press('Enter');
  await expect(dai(page)).toHaveCount(0);
});

test('giỏ đang có hàng: mở hoá đơn khác, bấm lại không mở thêm; đủ 10 hoá đơn thì chặn; không mã nào bán được thì chặn', async ({ page }) => {
  await don('OLNHIEU', 'OLB2'); await don('OLNHIEU', 'OLB3'); await don('OLNHIEU', 'OLB4', { skus: ['KHONG-CO'] });
  await open(page, 'OLNHIEU');
  await scan(page, HANG.sua.barcode);
  await expect(row(page, HANG.sua.name)).toHaveCount(1);
  const tabs = page.locator('.ks-tab');
  for (let i = 0; i < 2; i++) {
    await hoanTat(page, 'OLB2');
    await expect(dai(page)).toContainText('OLB2');
    await expect(tabs).toHaveCount(2);
    await expect(page.locator('.ks-lines tbody tr')).toHaveCount(1);
    await expect(row(page, HANG.khan.name)).toHaveCount(1);
  }
  await tabs.first().getByRole('button').first().click();
  await expect(row(page, HANG.sua.name)).toHaveCount(1);
  await expect(dai(page)).toHaveCount(0);
  while (await tabs.count() < 10) { const c = await tabs.count(); await page.getByRole('button', { name: 'Thêm hoá đơn' }).click(); await expect(tabs).toHaveCount(c + 1); }
  await scan(page, HANG.sua.barcode);
  await expect(row(page, HANG.sua.name)).toHaveCount(1);
  await hoanTat(page, 'OLB3');
  await expect(page.getByTestId('online-refused')).toContainText('Đã mở đủ 10 hoá đơn');
  await expect(tabs).toHaveCount(10); await expect(dai(page)).toHaveCount(0);
  await page.getByRole('link', { name: 'Về Đơn online' }).click();
  await page.getByTestId('ol-OLB4').getByRole('button', { name: 'Hoàn tất – Thu tiền' }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'không mã hàng nào có trong danh mục (KHONG-CO)' })).toBeVisible();
  await expect(page).toHaveURL(/don-online/);
});

test('mất trả lời: đọc đơn hỏng thì bấm lại được; chốt xong mất trả lời, tải lại rồi gửi lại chỉ một hoá đơn', async ({ page }) => {
  const id = await don('OLMAT', 'OLB5');
  await open(page, 'OLMAT');
  const sent = spy(page);
  let hong = true;
  await page.route(`**/api/v1/kiot/don-online/${id}*`, (r) => (hong ? r.abort('connectionreset') : r.continue()));
  await hoanTat(page, 'OLB5');
  await expect(page.getByTestId('online-refused')).toContainText('Chưa mở được hoá đơn cho đơn online');
  hong = false;
  await hoanTat(page, 'OLB5');
  await expect(dai(page)).toContainText('OLB5');
  await expect(page.getByTestId('online-refused')).toHaveCount(0);
  const net = await loseReplies(page, 1, true);
  await expect(page.getByTestId('total')).toContainText('70.000');
  await traTien(page);
  await expect.poll(() => net.processed).toBe(1);
  await page.goto(`/?lai=1#/ban-hang?don-online=${id}`); // bấm Hoàn tất lại từ một thẻ còn mở: về đúng hoá đơn đang chờ, không lập lần hai
  await expect(page.getByText('Chưa rõ đơn đã tạo hay chưa')).toBeVisible();
  await expect(page.locator('.ks-tab')).toHaveCount(1);
  await page.getByRole('button', { name: 'Gửi lại' }).click();
  await expect(receipt(page)).toBeVisible();
  expect(new Set(sent.map((x) => x.key)).size).toBe(1);
  expect([(await salesOf('OLMAT')).length, (await trang(id)).status]).toEqual([1, 'done']);
});

test('quầy khác đã thu đơn: chốt bị từ chối, không có hoá đơn thứ hai; mở lại thì báo đơn đã hoàn tất', async ({ page, request }) => {
  const id = await don('OLHAI', 'OLB6');
  await open(page, 'OLHAI');
  await hoanTat(page, 'OLB6');
  await expect(page.getByTestId('total')).toContainText('70.000');
  const kia = await client(request);
  await kia('/api/v1/kiot/ban-hang', { quay: 'OLHAI', lines: [{ line_key: '1', item_id: await itemId(HANG.khan.sku), qty: '2' }], payments: [{ method: 'TM', amount: '70000' }], online_id: id });
  await traTien(page);
  await expect(page.getByRole('alert').filter({ hasText: 'không thu tiền lần nữa' })).toBeVisible();
  expect((await salesOf('OLHAI')).length).toBe(1);
  await page.locator('.ks-tabs').getByRole('button', { name: 'Xóa giỏ' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Xoá giỏ' }).click();
  await expect(dai(page)).toHaveCount(0);
  await page.goto(`/#/ban-hang?don-online=${id}`);
  await expect(page.getByTestId('online-refused')).toContainText('Đơn OLB6 đang ở trạng thái Hoàn tất');
  await expect(page.locator('.ks-lines tbody tr')).toHaveCount(0);
});

test('cửa hàng thu hộ tiền ship: phí ship của đơn online vào ô tiền ship, khách trả gồm cả ship, tổng đơn không gồm', async ({ page }) => {
  const id = await don('OLSHIP', 'OLB7', { ship: 30000 });
  await query(`UPDATE tenants SET settings = jsonb_set(settings, '{kiot,ship_collect}', to_jsonb('on'::text)) WHERE code = 'e2e'`);
  try {
    await open(page, 'OLSHIP');
    const sent = spy(page);
    await hoanTat(page, 'OLB7');
    await expect(dai(page)).toContainText('OLB7');
    await expect(page.getByLabel('Tiền ship khách trả')).toHaveValue('30.000');
    await expect(dai(page)).not.toContainText('chưa nằm trong tổng');
    await expect(page.getByTestId('total')).toContainText('100.000'); // ô này là số khách phải trả, gồm tiền ship
    await traTien(page);
    await expect(receipt(page)).toBeVisible();
    expect(JSON.parse(sent[0]!.body)).toMatchObject({ online_id: id, ship_collect: '30000', expected_total: '70000', payments: [{ method: 'TM', amount: '100000' }] });
    expect((await trang(id)).status).toBe('done');
  } finally { await query(`UPDATE tenants SET settings = settings #- '{kiot,ship_collect}' WHERE code = 'e2e'`); }
});

test('khách đến lấy: nút chính là thu tiền, không qua Giao đi; đơn giao tận nơi đã xác nhận thì có lựa chọn khách lấy tại cửa hàng', async ({ page }) => {
  await don('OLTHU', 'OLB8'); await don('OLTHU', 'OLB9');
  await query("UPDATE kiot_online_order SET status = 'confirmed', address = CASE code WHEN 'OLB8' THEN '' ELSE address END WHERE tenant_id = 9001 AND code IN ('OLB8', 'OLB9')");
  await open(page, 'OLTHU');
  await page.goto('/#/don-online');
  const lay = page.getByTestId('ol-OLB8'), giao = page.getByTestId('ol-OLB9');
  await expect(lay.getByRole('button', { name: 'Khách lấy hàng – Thu tiền' })).toBeVisible();
  await expect(lay.getByRole('button', { name: 'Giao đi' })).toHaveCount(0);
  await expect(giao.getByRole('button', { name: 'Giao đi' })).toBeVisible();
  await expect(giao.getByRole('button', { name: /Thu tiền|Khách lấy/ })).toHaveCount(0);
  await giao.getByRole('button', { name: 'Chi tiết' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Khách lấy tại cửa hàng' }).click();
  await expect(dai(page)).toContainText('OLB9');
});
