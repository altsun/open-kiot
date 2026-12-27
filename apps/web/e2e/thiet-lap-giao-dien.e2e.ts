// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 07:52 PM Johnny Chu - Chu Hoàng Anh] P5-GD — E2E giao diện máy bán: chọn, hỏi lại, đổi ngay; quầy khác cùng chi nhánh nhận khi mở lại; giỏ đang làm còn nguyên; về mặc định.
import { expect, test } from '@playwright/test';
import { query } from './csdl';
import { dialog, HANG, open, row, scan } from './mau';

test.afterAll(() => query(`DELETE FROM kiot_thong_tin_in WHERE tenant_id = (SELECT id FROM tenants WHERE code = 'e2e')`));

test('đổi giao diện: hỏi lại, đổi ngay, giỏ còn nguyên, mở lại vẫn giữ, về mặc định được', async ({ page }) => {
  const khung = page.locator('.ks'), the = (name: string) => page.getByRole('button', { name: new RegExp(`^${name}`) });
  const primary = () => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--primary').trim());
  await open(page, 'QUYA');
  await scan(page, HANG.ao.barcode);
  await expect(row(page, HANG.ao.name)).toBeVisible();
  const goc = await primary();
  await page.goto('/#/thiet-lap/giao-dien');
  await expect(the('Xanh OpenSilk')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('button', { name: 'Quay lại mặc định' })).toBeDisabled();
  await the('Tết Âm lịch').click();
  await dialog(page).getByRole('button', { name: 'Thôi' }).or(dialog(page).getByRole('button', { name: 'Huỷ' })).first().click();
  await expect(khung).toHaveAttribute('data-giao-dien', 'mac_dinh');
  await the('Tết Âm lịch').click();
  await dialog(page).getByRole('button', { name: 'Đổi giao diện' }).click();
  await expect(khung).toHaveAttribute('data-giao-dien', 'tet_am_lich');
  await expect(the('Tết Âm lịch')).toHaveAttribute('aria-pressed', 'true');
  expect(await primary()).toBe('#B3141B');
  await page.goto('/#/ban-hang');
  await expect(row(page, HANG.ao.name)).toBeVisible();
  await page.reload();
  await expect(khung).toHaveAttribute('data-giao-dien', 'tet_am_lich');
  await expect(row(page, HANG.ao.name)).toBeVisible();
  await page.goto('/#/thiet-lap/giao-dien');
  await page.getByRole('button', { name: 'Quay lại mặc định' }).click();
  await dialog(page).getByRole('button', { name: 'Đổi giao diện' }).click();
  await expect(khung).toHaveAttribute('data-giao-dien', 'mac_dinh');
  expect(await primary()).toBe(goc);
});
