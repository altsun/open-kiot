// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 02:48 AM Johnny Chu - Chu Hoàng Anh] L4-VAO-MAY-BAN — E2E đăng nhập và đăng xuất: thu ngân luôn về máy bán, quản lý vào được khung quản trị. Theo open-pos@104b3075:tests/test-pos-login-rules.php.
import { expect, test } from '@playwright/test';
import { query } from './csdl';
import { MAT_KHAU, open, signIn } from './mau';

const admin = 'Quản trị cửa hàng';
test('thu ngân đăng nhập ở địa chỉ trống hay địa chỉ quản trị đều về máy bán; đang bán mà gõ địa chỉ quản trị cũng về', async ({ page }) => {
  for (const at of ['/', '/#/kiot.quay/list']) {
    await query('DELETE FROM auth_throttle');
    await page.goto(at);
    await page.locator('input[type="email"], input[name="email"]').first().fill('lan@vi-du.test');
    await page.locator('input[type="password"]').first().fill(MAT_KHAU);
    await page.keyboard.press('Enter');
    await expect(page.getByRole('combobox', { name: 'Quầy', exact: true })).toBeVisible();
    await expect(page).toHaveURL(/#\/ban-hang$/);
    await expect(page.getByText(admin)).toHaveCount(0);
    if (at === '/') { await page.getByRole('button', { name: /Đăng xuất/ }).click(); await expect(page.locator('input[type="password"]')).toBeVisible(); }
  }
  for (const at of ['/#/kiot.gia/list', '/#/kiot.ket-noi-ke-toan/list']) {
    const denied = page.waitForURL(/#\/ban-hang$/);
    await page.goto(at);
    await denied;
    await expect(page.getByRole('combobox', { name: 'Quầy', exact: true })).toBeVisible();
  }
});

test('quản lý vẫn vào khung quản trị ở địa chỉ trống', async ({ page }) => {
  await signIn(page, 'quan-ly@vi-du.test');
  await expect(page.getByRole('combobox', { name: 'Quầy', exact: true })).toBeVisible();
  await page.goto('/');
  await expect(page.getByText(admin)).toBeVisible();
  await expect(page.getByRole('link', { name: 'Giá bán' })).toBeVisible();
});

test('đăng xuất ở máy bán thì về màn đăng nhập; tải lại hay bấm lùi vẫn ở đó, đăng nhập lại thì vào máy bán', async ({ page }) => {
  await open(page, 'TRONG');
  await page.getByRole('link', { name: 'Đơn hàng' }).click();
  await page.getByRole('button', { name: /Đăng xuất/ }).click();
  const pass = page.locator('input[type="password"]');
  await expect(pass).toBeVisible();
  await page.reload();
  await expect(pass).toBeVisible();
  await page.goBack();
  await expect(pass).toBeVisible();
  await signIn(page);
  await expect(page.getByRole('combobox', { name: 'Quầy', exact: true })).toBeVisible();
});
