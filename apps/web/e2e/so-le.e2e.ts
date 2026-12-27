// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 02:12 AM Johnny Chu - Chu Hoàng Anh] L1-SO-LE — E2E bán số lẻ trên API + PostgreSQL thật: chủ đánh dấu Kg và bật ở Thiết lập, thu ngân gõ 0,3 Kg và thu đúng tiền; đổi ĐVT, tồn không đủ, tắt công tắc.
import { expect, test, type Page } from '@playwright/test';
import { query, salesOf } from './csdl';
import { HANG_RIENG, confirm, dialog, itemId, open, receipt, row, scan } from './mau';

const CHU = 'chu-so-le@vi-du.test', RAU = HANG_RIENG.SOLE;
const dong = (p: Page) => row(p, RAU.name), sl = (p: Page) => dong(p).getByLabel(/^Số lượng/), dvt = (p: Page) => dong(p).getByLabel(/^Đơn vị tính/), tong = (p: Page) => p.getByTestId('total');
const go = async (p: Page, so: string) => { await sl(p).fill(so); await p.keyboard.press('Enter'); };
const bat = async (p: Page, ten: RegExp, xong: string) => {
  await p.goto('/#/thiet-lap/ban-so-le');
  await p.getByRole('radio', { name: ten }).check();
  await expect(p.getByRole('button', { name: 'Lưu', exact: true })).toBeDisabled();
  await p.getByLabel('Lý do đổi').fill('bán rau theo cân');
  await p.getByRole('button', { name: 'Lưu', exact: true }).click();
  await expect(p.getByRole('status').filter({ hasText: xong })).toBeVisible();
};
test.beforeAll(async () => {
  await query(`INSERT INTO users (tenant_id, email, full_name, password_hash, role, password_set_at) SELECT tenant_id, $1, 'Chủ rau', password_hash, 'owner', now() FROM users WHERE email = 'quan-ly@vi-du.test' ON CONFLICT DO NOTHING`, [CHU]);
});

test('mặc định chỉ gõ được số nguyên; chủ đánh dấu Kg và bật thì bán 0,3 Kg ra đúng tiền, Gam vẫn số nguyên', async ({ page }) => {
  await open(page, 'SOLE', CHU);
  await scan(page, RAU.barcode);
  await dvt(page).selectOption('Kg');
  await go(page, '1,5');
  await expect(sl(page)).toHaveValue('1');
  await dong(page).getByRole('button', { name: /^Bỏ/ }).click();

  await bat(page, /^Bật/, 'Đã bật bán số lẻ');
  await page.getByLabel('Tìm theo mã hoặc tên hàng').fill(RAU.sku);
  await page.getByRole('button', { name: 'Tìm', exact: true }).click();
  await page.getByRole('checkbox', { name: `Bán số lẻ ${RAU.name}, Kg` }).click();
  await expect(page.getByRole('status').filter({ hasText: `${RAU.name}: Kg được bán số lẻ` })).toBeVisible();
  await expect(page.getByRole('checkbox', { name: `Bán số lẻ ${RAU.name}, Kg` })).toBeChecked();
  await expect(page.getByRole('checkbox', { name: `Bán số lẻ ${RAU.name}, Gam` })).not.toBeChecked();

  await page.goto('/#/ban-hang');
  await scan(page, RAU.barcode);
  await dvt(page).selectOption('Kg');
  await go(page, '0,325');
  await expect(tong(page)).toContainText('11.700');
  await go(page, '0,3255'); // quá 3 chữ số lẻ: giữ số cũ
  await expect(sl(page)).toHaveValue('0,325');
  await go(page, '0.5');
  await expect(tong(page)).toContainText('18.000');
  await dong(page).getByRole('button', { name: /^Tăng/ }).click();
  await expect(sl(page)).toHaveValue('1,5');
  await dong(page).getByRole('button', { name: /^Giảm/ }).click();
  await expect(sl(page)).toHaveValue('0,5');
  await expect(dong(page).getByRole('button', { name: /^Giảm/ })).toBeDisabled();

  await dvt(page).selectOption('Gam');
  await expect(sl(page)).toHaveValue('1');
  await expect(page.getByRole('status').filter({ hasText: 'Đổi sang Gam: số lượng 0,5 → 1' })).toBeVisible();
  await expect(tong(page)).toContainText('36');
  await dvt(page).selectOption('Kg');
  await go(page, '0,3');
  await expect(tong(page)).toContainText('10.800');
  await page.keyboard.press('F7');
  await expect(confirm(page)).toBeEnabled();
  await page.keyboard.press('Enter');
  await expect(receipt(page)).toBeVisible();
  const [don] = await salesOf('SOLE');
  expect(Number(don!.total)).toBe(10800);
  expect(await query('SELECT unit_qty::float8 AS q, qty_base::float8 AS goc FROM kiot_sale_line WHERE item_id = $1', [await itemId(RAU.sku)])).toEqual([{ q: 0.3, goc: 300 }]);
});

test('tồn không đủ thì kẹp số lẻ mà không hạ ĐVT; tắt công tắc lúc giỏ đang lẻ thì phải gõ lại số nguyên mới bán được', async ({ page }) => {
  await open(page, 'SOLE', CHU);
  await scan(page, RAU.barcode);
  await dvt(page).selectOption('Kg');
  await go(page, '0,3');
  await expect(tong(page)).toContainText('10.800');
  const ton = async (n: number) => query('UPDATE kiot_stock_balance SET qty_base = $2 WHERE item_id = $1', [await itemId(RAU.sku), n]);
  await ton(250);
  await page.keyboard.press('F7');
  await expect(page.getByTestId('verify').locator('li')).toHaveText([/Số lượng 0,3 → 0,25 Kg \(tồn chỉ còn 250\)/]);
  await dialog(page).getByRole('button', { name: 'Đã hiểu' }).click();
  await expect(sl(page)).toHaveValue('0,25');
  await expect(tong(page)).toContainText('9.000');
  await ton(5000);

  await bat(page, /^Tắt/, 'Đã tắt bán số lẻ');
  await page.goto('/#/ban-hang');
  await expect(page.getByText(`${RAU.name}: ĐVT này chỉ bán theo số nguyên`)).toBeVisible();
  await go(page, '2');
  await expect(tong(page)).toContainText('72.000');
  await page.keyboard.press('F7');
  await expect(confirm(page)).toBeEnabled();
});
