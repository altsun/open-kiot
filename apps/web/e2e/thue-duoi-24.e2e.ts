// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 09:52 PM Johnny Chu - Chu Hoàng Anh] P5-HDDT-24 — E2E hàng dưới 24 tháng: chủ khai mã ở Thiết lập, thu ngân gửi thuế thì bị nhắc rồi mới gửi. API + PostgreSQL thật, nhà cung cấp là GIẢ LẬP.
import { expect, test, type Page } from '@playwright/test';
import { query } from './csdl';
import { client, dialog, HANG, HANG_RIENG, itemId, open } from './mau';

const CHU = 'chu-cua-hang@vi-du.test', SUA = HANG_RIENG.DUOI24;
const noi = (issuer: string) => query(`UPDATE tenants SET settings = jsonb_set(settings, '{kiot,einvoice_issuer}', to_jsonb($1::text)) WHERE code = 'e2e'`, [issuer]);
const xoa = () => query('DELETE FROM kiot_hang_duoi_24');
const box = (p: Page) => p.getByTestId('einvoice'), nut = (p: Page, ten: string) => dialog(p).getByRole('button', { name: ten, exact: true });
test.beforeAll(async () => {
  await noi('kiot'); await xoa();
  await query(`INSERT INTO users (tenant_id, email, full_name, password_hash, role, password_set_at) SELECT tenant_id, $1, 'Chủ', password_hash, 'owner', now() FROM users WHERE email = 'quan-ly@vi-du.test' ON CONFLICT DO NOTHING`, [CHU]);
});
test.afterAll(async () => { await xoa(); await noi('none'); });

test('chủ dán mã: mã lạ thì báo và không thêm gì, đúng thì có tên hàng, bỏ được; gửi thuế đơn có hàng đó thì nhắc lần đầu, quà bị khoá, bấm lần nữa mới gửi', async ({ page, request }) => {
  await open(page, 'THUE', CHU);
  await page.goto('/#/thiet-lap/hang-duoi-24');
  const o = page.getByLabel('Thêm mã hàng'), them = page.getByRole('button', { name: 'Thêm vào danh sách' }), bang = page.getByRole('table', { name: 'Hàng dưới 24 tháng' });
  await expect(them).toBeDisabled();
  await o.fill(`${SUA.sku}\nMA-LA`);
  await them.click();
  await expect(page.getByRole('alert')).toContainText('Không có mã hàng: MA-LA');
  await expect(bang).toContainText('Chưa có mã nào.');
  await o.fill(`${SUA.sku}, ${HANG.ao.sku}`);
  await them.click();
  await expect(page.getByRole('status').filter({ hasText: 'Đã thêm 2 mã.' })).toBeVisible();
  await expect(bang).toContainText(SUA.name);
  await page.getByRole('button', { name: `Bỏ ${HANG.ao.sku} khỏi danh sách` }).click();
  await expect(bang).not.toContainText(HANG.ao.name);

  const lap = await client(request);
  const sale = await lap('/api/v1/kiot/ban-hang', { quay: 'THUE', lines: [{ line_key: '1', item_id: await itemId(SUA.sku), qty: '1' }, { line_key: '2', item_id: await itemId(HANG.ao.sku), qty: '1', is_gift: true, manual_reason: 'Khách quen' }], payments: [{ method: 'TM', amount: SUA.price }] });
  await page.getByRole('link', { name: 'Gửi thuế', exact: true }).click();
  await expect(page.getByRole('row').filter({ hasText: sale.sale_no! })).toContainText('Có SP dưới 24 tháng');
  await page.getByText(sale.sale_no!, { exact: true }).click();
  const qua = box(page).getByRole('checkbox', { name: `Gửi thuế ${HANG.ao.name}` });
  await expect(qua).not.toBeChecked();
  await expect(qua).toBeDisabled();
  await nut(page, 'Gửi thuế').click();
  await expect(box(page).getByRole('alert')).toContainText(`Đơn có hàng dưới 24 tháng (${SUA.sku})`);
  await box(page).getByLabel('Tên người mua', { exact: true }).fill('Chị Mẫu'); // sửa là hỏi lại từ đầu
  await expect(box(page).getByRole('alert')).toHaveCount(0);
  await page.keyboard.press('Enter');
  await expect(box(page).getByRole('alert')).toContainText('bấm gửi lần nữa');
  await expect(box(page)).toHaveAttribute('data-state', 'none');
  await page.keyboard.press('Enter');
  await expect(box(page)).toHaveAttribute('data-state', 'done', { timeout: 15_000 });
  await expect(qua).not.toBeChecked();
});

// L3-QUA-CHUA-RO: xoá lý do tặng thẳng ở CSDL để dựng quà không còn dấu vết nguồn
test('quà không rõ của hàng nào: hộp nêu tên quà, không tự bỏ; bỏ chọn rồi gửi thì quà không lên hoá đơn', async ({ page, request }) => {
  await query('INSERT INTO kiot_hang_duoi_24 (tenant_id, sku, created_by) SELECT id, $1, $2 FROM tenants WHERE code = $3 ON CONFLICT DO NOTHING', [SUA.sku, 'test', 'e2e']);
  await open(page, 'THUE');
  const lap = await client(request);
  const sale = await lap('/api/v1/kiot/ban-hang', { quay: 'THUE', lines: [{ line_key: '1', item_id: await itemId(SUA.sku), qty: '1' }, { line_key: '2', item_id: await itemId(HANG.ao.sku), qty: '1', is_gift: true, manual_reason: 'Khách quen' }], payments: [{ method: 'TM', amount: SUA.price }] });
  const { id } = (await query('SELECT id::text FROM kiot_sale WHERE sale_no = $1', [sale.sale_no]))[0]!;
  await query(`SET session_replication_role = replica; UPDATE kiot_sale_line SET manual_reason = '' WHERE line_key = '2' AND sale_id = ${Number(id)}; SET session_replication_role = DEFAULT`);
  await page.getByRole('link', { name: 'Gửi thuế', exact: true }).click();
  await page.getByText(sale.sale_no!, { exact: true }).click();
  await expect(box(page).getByRole('note')).toContainText(`Không rõ quà này tặng kèm hàng nào: ${HANG.ao.name}.`);
  const qua = box(page).getByRole('checkbox', { name: `Gửi thuế ${HANG.ao.name}` });
  await expect(qua).toBeChecked();
  await expect(qua).toBeEnabled();
  await qua.uncheck();
  await nut(page, 'Gửi thuế').click();
  await expect(box(page).getByRole('alert')).toContainText('Đơn có hàng dưới 24 tháng');
  await nut(page, 'Gửi thuế').click();
  await expect(box(page)).toHaveAttribute('data-state', 'done', { timeout: 15_000 });
  await expect(qua).not.toBeChecked();
  await expect(box(page).getByRole('note')).toHaveCount(0);
});
