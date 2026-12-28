// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 05:23 PM Johnny Chu - Chu Hoàng Anh] L1-VOUCHER-GIAY — E2E thu bằng voucher giấy trong hộp chia tiền: số tờ, báo lẻ mệnh giá, đơn lưu đúng loại, bill và chi tiết đơn ghi số tờ; loại vừa ngừng nhận.
import { expect, test, type Page } from '@playwright/test';
import { query } from './csdl';
import { HANG, dialog, open, receipt, scan, spyPrint } from './mau';

const dat = (ma: string, gia: number, dung = true) => query(`INSERT INTO kiot_voucher_giay (tenant_id, ma, ten, menh_gia, dang_dung, chi_nhanh) SELECT q.tenant_id, $1, $2, $3, $4, '' FROM kiot_quay q WHERE q.code = 'VCGIAY' ON CONFLICT (tenant_id, ma) DO UPDATE SET dang_dung = excluded.dang_dung`, [ma, `Voucher ${ma}`, gia, dung]);
const tick = (p: Page, ten: string) => dialog(p).getByRole('checkbox', { name: ten }), tien = (p: Page, ten: string) => dialog(p).getByLabel(`Số tiền ${ten}`, { exact: true }), xong = (p: Page) => dialog(p).getByRole('button', { name: 'Xác nhận' });
test.beforeAll(async () => { await dat('50K', 50000); await dat('20K', 20000); });
test.afterAll(() => query("UPDATE kiot_voucher_giay SET dang_dung = false WHERE ma IN ('50K', '20K')"));

test('voucher mệnh giá: tick điền số tờ còn vừa, gõ lẻ thì báo dưới dòng; đơn, bill và chi tiết đơn ghi loại và số tờ', async ({ page }) => {
  const printed = await spyPrint(page);
  await open(page, 'VCGIAY');
  await scan(page, HANG.ta.barcode); // 215.000
  await expect(page.getByTestId('total')).toHaveText('215.000');
  await page.keyboard.press('F9');
  await expect(tick(page, 'Thẻ')).toBeChecked();
  await tick(page, 'Thẻ').uncheck();
  await tick(page, 'Voucher 50K').check();
  await expect(tien(page, 'Voucher 50K')).toHaveValue('200.000');
  await expect(dialog(page)).toContainText('× 4 tờ');
  await expect(xong(page)).toBeDisabled(); // còn thiếu 15.000
  await tick(page, 'Thẻ').check();
  await expect(tien(page, 'Thẻ')).toHaveValue('15.000');
  await tien(page, 'Voucher 50K').fill('120000');
  await expect(dialog(page).getByText('Phải là bội số của 50.000đ — gần nhất: 100.000đ').first()).toBeVisible();
  await expect(xong(page)).toBeDisabled();
  await tien(page, 'Voucher 50K').fill('100000');
  await tien(page, 'Voucher 20K').fill('60000');
  await expect(tien(page, 'Thẻ')).toHaveValue('55.000');
  await expect(xong(page)).toBeEnabled();
  await page.keyboard.press('Enter');
  await expect(receipt(page)).toContainText('Voucher 50K × 2 tờ');
  await expect(receipt(page)).toContainText('Voucher 20K × 3 tờ');
  await page.keyboard.press('p');
  await expect.poll(() => printed.length).toBe(1);
  expect(printed[0]!.text.replace(/\s+/g, ' ')).toMatch(/Voucher 20K × 3 tờ ?60\.000 ?Voucher 50K × 2 tờ ?100\.000/);
  const id = await receipt(page).getAttribute('data-sale-id');
  await page.keyboard.press('Enter');
  expect(await query("SELECT v.code, v.name, v.amount::text, v.sheets FROM kiot_sale_voucher v JOIN kiot_sale s ON s.id = v.sale_id WHERE s.doc_ref = $1 ORDER BY v.code", [id])).toEqual([{ code: '20K*3', name: 'Voucher 20K', amount: '60000.00', sheets: 3 }, { code: '50K*2', name: 'Voucher 50K', amount: '100000.00', sheets: 2 }]);
  await page.goto(`/#/don-hang/${encodeURIComponent(id!)}`);
  await expect(page.getByTestId('paid-line').filter({ hasText: 'Voucher 50K × 2 tờ' })).toContainText('100.000');
});

test('loại voucher vừa ngừng nhận: máy chủ từ chối, giỏ còn nguyên, mở lại hộp thì hết dòng đó', async ({ page }) => {
  await open(page, 'VCGIAY');
  await scan(page, HANG.ta.barcode);
  await page.keyboard.press('F9');
  await tien(page, 'Voucher 20K').fill('20000');
  await expect(xong(page)).toBeEnabled();
  await dat('20K', 20000, false);
  await page.keyboard.press('Enter');
  await expect(page.getByRole('alert').filter({ hasText: 'không nhận voucher giấy' })).toBeVisible();
  await expect(page.getByTestId('total')).toHaveText('215.000');
  await page.keyboard.press('F9');
  await expect(tick(page, 'Voucher 50K')).toBeVisible();
  await expect(tick(page, 'Voucher 20K')).toHaveCount(0);
});
