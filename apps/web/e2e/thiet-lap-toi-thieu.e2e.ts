// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 07:12 PM Johnny Chu - Chu Hoàng Anh] P5-TT — E2E đơn tối thiểu: chủ đặt mức, quầy bán dưới mức thì thấy câu báo và giỏ còn nguyên; hạ mức thì bán được.
import { expect, test } from '@playwright/test';
import { query, salesOf } from './csdl';
import { confirm, dialog, HANG, open, receipt, row, scan } from './mau';

const CHU = 'chu-toi-thieu@vi-du.test';
test.beforeAll(async () => {
  await query(`INSERT INTO users (tenant_id, email, full_name, password_hash, role, password_set_at) SELECT tenant_id, $1, 'Chủ', password_hash, 'owner', now() FROM users WHERE email = 'quan-ly@vi-du.test' ON CONFLICT DO NOTHING`, [CHU]);
});

test('đơn tối thiểu: dưới mức thì báo số tiền cần có, giỏ còn nguyên, không có đơn; hạ mức rồi thu lại được', async ({ page, browser }) => {
  await open(page, 'QUYA', CHU);
  await page.goto('/#/thiet-lap/don-toi-thieu');
  const input = page.getByLabel('Tổng đơn tối thiểu (đồng)'), save = page.getByRole('button', { name: 'Lưu' });
  await expect(input).toHaveValue('1.000');
  await input.fill('-5');
  await expect(save).toBeDisabled();
  try {
    await input.fill('150000');
    await save.click();
    await expect(page.getByText('Đã lưu')).toBeVisible();
    await expect(input).toHaveValue('150.000');

    const quay = await (await browser.newContext()).newPage(), before = (await salesOf('QUYA')).length;
    await open(quay, 'QUYA');
    await scan(quay, HANG.ao.barcode);
    await quay.keyboard.press('F7');
    await confirm(quay).click();
    await expect(quay.getByRole('alert').filter({ hasText: 'Tổng thanh toán phải từ 150.000đ trở lên' }).first()).toBeVisible();
    expect(await salesOf('QUYA')).toHaveLength(before);
    await quay.keyboard.press('Escape');
    await expect(row(quay, HANG.ao.name)).toBeVisible();

    await input.fill('100.000');
    await save.click();
    await expect(page.getByText('Đã lưu')).toBeVisible();
    await quay.keyboard.press('F7');
    await confirm(quay).click();
    await expect(receipt(quay)).toBeVisible();
    await expect(dialog(quay)).toBeVisible();
    expect(await salesOf('QUYA')).toHaveLength(before + 1);
    await quay.context().close();
  } finally {
    await page.goto('/#/thiet-lap/don-toi-thieu');
    await input.fill('1000');
    await save.click();
    await expect(input).toHaveValue('1.000');
  }
});

test('người chỉ có quyền xem thấy mức mà không sửa được', async ({ page }) => {
  await open(page, 'QUYA', 'quan-ly@vi-du.test');
  await page.goto('/#/thiet-lap/don-toi-thieu');
  await expect(page.getByLabel('Tổng đơn tối thiểu (đồng)')).toHaveAttribute('readonly', '');
  await expect(page.getByRole('button', { name: 'Lưu' })).toHaveCount(0);
});
