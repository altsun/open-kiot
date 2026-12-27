// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 01:38 AM Johnny Chu - Chu Hoàng Anh] L1-KHOA-QR — E2E ô Hình thức TT theo cấu hình QR của cửa hàng, trên API + PostgreSQL thật: chưa khai thì QR bị khoá kèm lý do; đã khai thì ẩn Chuyển khoản, F8 mở thẳng QR; cấu hình đổi giữa ca thì ô đổi theo.
import { expect, test, type Page } from '@playwright/test';
import { query } from './csdl';
import { HANG, dialog, open, scan } from './mau';

const o = (p: Page) => p.getByLabel('Hình thức TT');
const dong = (p: Page) => o(p).locator('option');
const don = async (quay: string) => (await query('SELECT s.sale_status AS st FROM kiot_sale s JOIN kiot_quay q ON q.id = s.quay_id WHERE q.code = $1', [quay])).map((x) => x.st);

test('cửa hàng chưa khai QR: dòng QR bị khoá kèm lý do, F8 là Chuyển khoản, hộp chia tiền không có QR và dồn phần chênh vào thẻ', async ({ page }) => {
  await open(page, 'QRCHUA');
  await scan(page, HANG.khan.barcode);
  await expect(page.getByTestId('total')).toContainText('35.000');
  await expect(dong(page)).toHaveText(['Chọn hình thức', 'Tiền mặt (F7)', 'Chuyển khoản (F8)', 'Thẻ', 'Chuyển khoản QR (chưa khai tài khoản QR)', 'Đa hình thức (F9)']);
  await expect(dong(page).filter({ hasText: 'Chuyển khoản QR' })).toBeDisabled();
  await expect(o(page)).toHaveAttribute('title', /chưa gửi cấu hình nhận tiền QR/);
  await page.keyboard.press('F9');
  await expect(dialog(page).getByRole('checkbox')).toHaveCount(3);
  await expect(dialog(page).getByLabel('Số tiền Thẻ')).toHaveValue('35.000');
  await page.keyboard.press('Escape');
  await page.keyboard.press('F8');
  await expect(o(page)).toHaveValue('CK');
  await expect(dialog(page).getByLabel('Số tiền Chuyển khoản', { exact: true })).toHaveValue('35.000');
  expect(await don('QRCHUA')).toEqual([]);
});

test('cửa hàng đã khai QR: không có dòng Chuyển khoản, F8 lập đơn chờ QR ngay; cấu hình bị trả lại giữa ca thì khoá, nêu lý do, không lập đơn', async ({ page }) => {
  await open(page, 'QRKHOA');
  await scan(page, HANG.khan.barcode);
  await expect(page.getByTestId('total')).toContainText('35.000');
  await expect(dong(page)).toHaveText(['Chọn hình thức', 'Tiền mặt (F7)', 'Thẻ', 'Chuyển khoản QR (F8)', 'Đa hình thức (F9)']);
  await page.keyboard.press('F8');
  await expect(page.getByTestId('qr')).toBeVisible();
  await expect(page.getByTestId('qr-amount')).toHaveText(/35\.000/);
  expect(await don('QRKHOA')).toEqual(['awaiting_payment']);
  await dialog(page).getByRole('button', { name: 'Đóng', exact: true }).last().click();
  await scan(page, HANG.khan.barcode);
  await expect(page.getByTestId('total')).toContainText('35.000');
  await o(page).selectOption('QR');
  await query("UPDATE kiot_qr_config SET status = 'pending' WHERE tenant_id = 9001 AND chi_nhanh = 'CNCOQR'");
  try {
    await page.evaluate(() => window.dispatchEvent(new Event('focus')));
    await expect(dong(page)).toHaveText(['Chọn hình thức', 'Tiền mặt (F7)', 'Chuyển khoản (F8)', 'Thẻ', 'Chuyển khoản QR (chưa khai tài khoản QR)', 'Đa hình thức (F9)']);
    await expect(o(page)).toHaveValue('');
    await page.getByRole('button', { name: 'Thanh toán', exact: true }).click();
    await expect(page.getByRole('status').filter({ hasText: 'chưa được duyệt' })).toContainText('Chọn hình thức khác hoặc vào "Cấu hình QR và bill bán hàng".');
    await expect(page.getByRole('alert')).toHaveText('Chọn hình thức thanh toán');
    await expect(dialog(page)).toHaveCount(0);
    expect(await don('QRKHOA')).toEqual(['awaiting_payment']);
    await page.keyboard.press('F7');
    await expect(dialog(page)).toContainText('Thanh toán tiền mặt');
    await expect(page.getByText('Chọn hình thức khác hoặc vào')).toHaveCount(0);
  } finally { await query("UPDATE kiot_qr_config SET status = 'approved' WHERE tenant_id = 9001 AND chi_nhanh = 'CNCOQR'"); }
});
