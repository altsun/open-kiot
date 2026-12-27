// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 10:45 PM Johnny Chu - Chu Hoàng Anh] P5-QUATHUE — E2E mục Quà có gửi thuế: chủ bật chặn thì máy bán không ra được đơn tặng mã có gửi thuế, trả về chỉ nhắc thì ra được. API + PostgreSQL thật.
import { expect, test, type Page } from '@playwright/test';
import { query, salesOf } from './csdl';
import { confirm, dialog, HANG, open, receipt, scan } from './mau';

const CHU = 'chu-cua-hang@vi-du.test', tat = () => query(`UPDATE tenants SET settings = settings #- '{kiot,gift_tax_block}' WHERE code = 'e2e'`);
test.beforeAll(async () => {
  await tat();
  await query(`INSERT INTO users (tenant_id, email, full_name, password_hash, role, password_set_at) SELECT tenant_id, $1, 'Chủ', password_hash, 'owner', now() FROM users WHERE email = 'quan-ly@vi-du.test' ON CONFLICT DO NOTHING`, [CHU]);
});
test.afterAll(tat);

test('chủ bật chặn kèm lý do: đơn tặng mã có gửi thuế không ra, giỏ còn nguyên; trả về chỉ nhắc thì ra đơn', async ({ page }) => {
  const doi = async (p: Page, ten: RegExp, lyDo: string) => {
    await p.goto('/#/thiet-lap/qua-tang');
    await p.getByRole('radio', { name: ten }).check();
    await expect(p.getByRole('button', { name: 'Lưu', exact: true })).toBeDisabled();
    await p.getByLabel('Lý do đổi').fill(lyDo);
    await p.getByRole('button', { name: 'Lưu', exact: true }).click();
    await expect(p.getByRole('status').filter({ hasText: 'Đã lưu' })).toBeVisible();
  };
  await open(page, 'THUE', CHU);
  const truoc = (await salesOf('THUE')).length;
  await page.goto('/#/thiet-lap/qua-tang');
  await expect(page.getByRole('radio', { name: /Chỉ nhắc/ })).toBeChecked();
  await doi(page, /Chặn/, 'giữ đúng tồn thuế');
  await page.goto('/#/ban-hang');
  await scan(page, HANG.khan.barcode);
  await page.getByRole('button', { name: 'Thêm quà ngoài CTKM' }).click();
  await dialog(page).getByLabel('Hàng tặng').fill(HANG.mu.barcode);
  await page.keyboard.press('Enter');
  await dialog(page).getByLabel(/^Lý do tặng/).fill('khai trương');
  await dialog(page).getByRole('button', { name: 'Thêm quà', exact: true }).click();
  await page.keyboard.press('F7');
  await expect(confirm(page)).toBeEnabled();
  await page.keyboard.press('Enter');
  await expect(page.getByText(/quà.*không gửi thuế/i).first()).toBeVisible();
  await expect(receipt(page)).toHaveCount(0);
  expect(await salesOf('THUE')).toHaveLength(truoc);
  await page.keyboard.press('Escape');
  await doi(page, /Chỉ nhắc/, 'thử xong');
  await page.goto('/#/ban-hang');
  await expect(page.getByTestId('total')).toContainText('35.000'); // giỏ cũ còn nguyên, giá đã tính lại
  await page.keyboard.press('F7');
  await expect(confirm(page)).toBeEnabled();
  await page.keyboard.press('Enter');
  await expect(receipt(page)).toBeVisible();
  expect(await salesOf('THUE')).toHaveLength(truoc + 1);
});
