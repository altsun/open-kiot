// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 06:26 PM Johnny Chu - Chu Hoàng Anh] P5-MP — E2E mục Mã phiếu trên API + PostgreSQL thật: đổi kiểu, bán ra đúng mã mới, trả lại kiểu cũ; quyền xem, quyền sửa.
import { expect, test } from '@playwright/test';
import { query } from './csdl';
import { client, dialog, HANG, itemId, open } from './mau';

const CHU = 'chu-thiet-lap@vi-du.test';
test.beforeAll(async () => {
  await query(`INSERT INTO users (tenant_id, email, full_name, password_hash, role, password_set_at) SELECT tenant_id, $1, 'Chủ', password_hash, 'owner', now() FROM users WHERE email = 'quan-ly@vi-du.test' ON CONFLICT DO NOTHING`, [CHU]);
});

test('mã phiếu: chủ đổi kiểu cho chi nhánh, đơn kế tiếp ra mã mới; số thấp hơn sổ thì báo; trả về kiểu theo năm', async ({ page, request }) => {
  await open(page, 'QUYA', CHU);
  await page.getByRole('link', { name: 'Thiết lập' }).click();
  const row = page.getByRole('row').filter({ has: page.getByRole('cell', { name: 'CNQ', exact: true }) }), box = dialog(page), save = box.getByRole('button', { name: 'Lưu' });
  await expect(row).toContainText('HD theo năm');
  await row.getByRole('button', { name: 'Đổi' }).click();
  await box.getByRole('radio', { name: /^Nối tiếp phần mềm cũ/ }).check();
  await box.getByLabel('Mã cửa hàng trong số phiếu').fill('26 001');
  await expect(save).toBeDisabled(); // mã cửa hàng chỉ gồm chữ và số
  await box.getByLabel('Mã cửa hàng trong số phiếu').fill('26001');
  await box.getByLabel('Số phiếu bán cuối cùng đã dùng').fill('20504');
  await page.screenshot({ path: 'output/e2e/thiet-lap-ma-phieu.png' });
  await save.click();
  await expect(row).toContainText('26001AA20505');
  const post = await client(request);
  const sale = await post('/api/v1/kiot/ban-hang', { quay: 'QUYA', lines: [{ line_key: '1', item_id: await itemId(HANG.ao.sku), unit: HANG.ao.unit, qty: '1' }], payments: [{ method: 'TM', amount: HANG.ao.price }] });
  expect(sale.sale_no).toBe('26001AA20505');
  await page.reload();
  await expect(row).toContainText('26001AA20506');
  await row.getByRole('button', { name: 'Đổi' }).click();
  await box.getByLabel('Số phiếu bán cuối cùng đã dùng').fill('5');
  await save.click();
  await expect(box.getByRole('alert')).toBeVisible();
  await expect(row).toContainText('26001AA20506');
  await box.getByRole('radio', { name: /^Theo năm/ }).check();
  await save.click();
  await expect(box).toHaveCount(0);
  await expect(row).toContainText('HD theo năm');
});

test('thu ngân không xem được thiết lập', async ({ page }) => {
  await open(page, 'QUYA');
  await page.goto('/#/thiet-lap/ma-phieu');
  await expect(page.getByText('Bạn không có quyền xem thiết lập')).toBeVisible();
});

test('quản lý xem được mà không đổi được', async ({ page }) => {
  await open(page, 'QUYA', 'quan-ly@vi-du.test');
  await page.goto('/#/thiet-lap/ma-phieu');
  await expect(page.getByRole('row').filter({ has: page.getByRole('cell', { name: 'CNQ', exact: true }) })).toContainText('Theo năm');
  await expect(page.getByRole('button', { name: 'Đổi', exact: true })).toHaveCount(0);
});
