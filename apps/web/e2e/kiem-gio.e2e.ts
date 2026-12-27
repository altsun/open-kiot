// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 04:45 PM Johnny Chu - Chu Hoàng Anh] L1-KIEM-GIO — E2E kiểm giỏ trước khi mở hộp trả tiền, trên API + PostgreSQL thật.
import { expect, test, type Page } from '@playwright/test';
import { query } from './csdl';
import { HANG, confirm, dialog, itemId, open, receipt, row, scan } from './mau';

const box = (p: Page) => p.getByTestId('verify');
const ok = (p: Page) => dialog(p).getByRole('button', { name: 'Đã hiểu' });
const total = (p: Page) => p.getByTestId('total');
const qtyOf = (p: Page, name: string) => row(p, name).getByLabel(/^Số lượng/);
async function stock(sku: string, n: number) { await query('UPDATE kiot_stock_balance SET qty_base = $2 WHERE item_id = $1', [await itemId(sku), n]); }

test('tồn không đủ: kẹp số lượng, rồi hạ ĐVT; giỏ được sửa và phải bấm thanh toán lần nữa', async ({ page }) => {
  await open(page, 'KIEMTON');
  await scan(page, HANG.loc.barcode);
  await row(page, HANG.loc.name).getByLabel(/^Đơn vị tính/).selectOption('Lốc');
  await qtyOf(page, HANG.loc.name).fill('3'); await page.keyboard.press('Enter');
  await expect(total(page)).toContainText('90.000');
  await page.keyboard.press('F7');
  await expect(dialog(page)).toContainText('Giỏ vừa được cập nhật theo tồn & giá mới nhất');
  await expect(box(page).locator('li')).toHaveText([/Sữa tươi 180ml SUATUOISố lượng 3 → 2 Lốc \(tồn chỉ còn 10\)/]);
  await expect(ok(page)).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(dialog(page)).toHaveCount(0);
  await expect(total(page)).toContainText('60.000');
  await stock(HANG.loc.sku, 3);
  try {
    await page.keyboard.press('F7');
    await expect(box(page)).toContainText('Tồn còn 3 → không đủ 1 "Lốc", chuyển sang "Hộp"');
    await ok(page).click();
    await expect(row(page, HANG.loc.name).getByLabel(/^Đơn vị tính/)).toHaveValue('Hộp');
    await expect(qtyOf(page, HANG.loc.name)).toHaveValue('3');
    await expect(total(page)).toContainText('24.000');
    await page.keyboard.press('F7');
    await expect(dialog(page)).toContainText('Thanh toán tiền mặt');
  } finally { await stock(HANG.loc.sku, 10); }
});

test('giá và thuế suất vừa đổi: báo cũ và mới trước khi thu tiền, tổng theo số mới', async ({ page }) => {
  await open(page, 'KIEMGIA');
  await scan(page, HANG.ao.barcode);
  await expect(total(page)).toContainText('100.000');
  const id = await itemId(HANG.ao.sku);
  await query('UPDATE kiot_gia SET gia = 110000 WHERE item_id = $1', [id]);
  await query("UPDATE kiot_hang_ban SET tax_code = 'R10' WHERE item_id = $1", [id]);
  try {
    await page.keyboard.press('F7');
    await expect(box(page).locator('li p')).toHaveText(['Đơn giá 100.000 → 110.000 / Cái', 'Thuế suất 8% → 10%']);
    await ok(page).click();
    await expect(total(page)).toContainText('110.000');
    await page.keyboard.press('F7');
    await expect(confirm(page)).toBeEnabled();
    await page.keyboard.press('Enter');
    await expect(receipt(page).getByTestId('receipt-total')).toContainText('110.000');
  } finally {
    await query('UPDATE kiot_gia SET gia = 100000 WHERE item_id = $1', [id]);
    await query("UPDATE kiot_hang_ban SET tax_code = 'R08' WHERE item_id = $1", [id]);
  }
});

test('hàng vừa hết: chặn thanh toán, nêu tên và lý do; bấm bỏ các dòng không bán được thì bán tiếp phần còn lại', async ({ page }) => {
  await open(page, 'KIEMHET');
  await scan(page, HANG.gau.barcode, HANG.khan.barcode);
  await expect(total(page)).toContainText('95.000');
  await stock(HANG.gau.sku, 0);
  try {
    for (let i = 0; i < 2; i++) {
      await page.keyboard.press('F7');
      await expect(dialog(page)).toContainText('Có hàng không bán được');
      await expect(box(page).locator('li')).toHaveText([/Gấu bông GAUBONGHết hàng/]);
      if (i === 0) await ok(page).click();
    }
    await dialog(page).getByRole('button', { name: 'Bỏ các dòng không bán được' }).click();
    await expect(page.locator('.ks-lines tbody tr')).toHaveCount(1);
    await expect(total(page)).toContainText('35.000');
    await page.keyboard.press('F7');
    await expect(confirm(page)).toBeEnabled();
    await page.keyboard.press('Enter');
    await expect(receipt(page).getByTestId('receipt-total')).toContainText('35.000');
  } finally { await stock(HANG.gau.sku, 3); }
});

test('đang kiểm thì nút Thanh toán khoá kèm lý do; không hỏi được số mới thì cảnh báo và vẫn bán được', async ({ page }) => {
  await open(page, 'KIEMMANG');
  let tha = () => {};
  const cho = new Promise<void>((r) => { tha = r; });
  await page.route('**/kiot/ban-hang/hang-moi*', async (r) => { await cho; await r.abort('connectionreset'); });
  await scan(page, HANG.khan.barcode);
  await expect(total(page)).toContainText('35.000');
  await page.keyboard.press('F7');
  const pay = page.getByRole('button', { name: 'Thanh toán', exact: true });
  await expect(pay).toBeDisabled();
  await expect(pay).toHaveAttribute('title', 'Đang kiểm tồn và giá…');
  await expect(dialog(page)).toHaveCount(0);
  tha();
  await expect(page.getByText(/^Không kiểm được tồn & giá mới nhất/)).toBeVisible();
  await expect(confirm(page)).toBeEnabled();
  await page.keyboard.press('Enter');
  await expect(receipt(page)).toBeVisible();
});

test('quét thêm hàng trong lúc đang kiểm: kiểm lại cả món mới, không báo nhầm là ngừng bán', async ({ page }) => {
  await open(page, 'KIEMTHEM');
  let tha = () => {}, lan = 0;
  const cho = new Promise<void>((r) => { tha = r; });
  await page.route('**/kiot/ban-hang/hang-moi*', async (r) => { if (++lan === 1) await cho; await r.continue(); });
  await scan(page, HANG.khan.barcode);
  await expect(total(page)).toContainText('35.000');
  await page.keyboard.press('F7');
  await expect.poll(() => lan).toBe(1);
  await scan(page, HANG.ta.barcode);
  await expect(row(page, HANG.ta.name)).toBeVisible();
  tha();
  await expect(dialog(page)).toContainText('Thanh toán tiền mặt');
  await expect(box(page)).toHaveCount(0);
  expect(lan).toBe(2);
  await expect(dialog(page).locator('.ks-due b')).toContainText('250.000');
});
