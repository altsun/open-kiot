// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 04:17 PM Johnny Chu - Chu Hoàng Anh] L1-QUAY — E2E hộp trả tiền: tiền khách đưa, chia tiền, hộp QR, màn Đã chốt đơn. API + PostgreSQL thật.
import { expect, test } from '@playwright/test';
import { query } from './csdl';
import { HANG, confirm, dialog, open, receipt, scan } from './mau';

test('tiền khách đưa: để trống là đưa đúng, tự định dạng khi rời ô, bấm mệnh giá gợi ý, sang Đa hình thức; màn Đã chốt đơn đủ số', async ({ page }) => {
  await open(page, 'KHACHDUA');
  await scan(page, HANG.sua.barcode);
  await expect(page.getByTestId('total')).toContainText('430.000');
  await page.keyboard.press('F7');
  const given = dialog(page).getByLabel('Khách đưa'), change = dialog(page).getByTestId('change'), chips = dialog(page).locator('.ks-chips button');
  await expect(change).toHaveText(/^0/);
  await expect(confirm(page)).toBeEnabled();
  await given.fill('1000000');
  await given.blur();
  await expect(given).toHaveValue(/^1\.000\.000/);
  await expect(change).toContainText('570.000');
  await expect(chips).toHaveText([/^430\.000/, /^450\.000/, /^500\.000/, /^600\.000/]);
  await chips.nth(1).click();
  await expect(change).toContainText('20.000');
  await dialog(page).getByRole('button', { name: 'Đa hình thức (F9)' }).click();
  await expect(dialog(page)).toContainText('Thanh toán nhiều hình thức');
  await expect(page.getByLabel('Hình thức TT')).toHaveValue('SPLIT');
  await page.keyboard.press('Escape');
  await page.keyboard.press('F7');
  await expect(given).toHaveValue('');
  await chips.nth(1).click();
  await confirm(page).click();
  const line = (label: string) => receipt(page).locator('p').filter({ hasText: label }).locator('b').first();
  await expect(receipt(page).locator('p').first()).toHaveText(/^KháchKhách lẻ/);
  await expect(line('Số dòng hàng')).toHaveText('1');
  await expect(line('Tiền hàng / thuế')).toHaveText(/398\.148.* \/ 31\.852/);
  await expect(receipt(page).getByTestId('receipt-total')).toContainText('430.000');
  await expect(line('Khách đưa')).toContainText('450.000');
  await expect(receipt(page).getByTestId('receipt-change')).toContainText('20.000');
});

test('chia tiền: tick và bỏ tick mọi hình thức bày sẵn; mở lại hộp là dựng lại từ đầu', async ({ page }) => {
  await open(page, 'CHIALAI');
  await scan(page, HANG.sua.barcode);
  await expect(page.getByTestId('total')).toContainText('430.000');
  await page.keyboard.press('F9');
  const box = (name: string) => dialog(page).getByRole('checkbox', { name, exact: true }), amount = (name: string) => dialog(page).getByLabel(`Số tiền ${name}`, { exact: true });
  await expect(dialog(page).locator('.ks-split label')).toHaveText([/Tiền mặt/, /Chuyển khoản/, /Thẻ/, /Chuyển khoản QR/]);
  await expect(box('Chuyển khoản')).toBeChecked();
  await amount('Tiền mặt').fill('100000');
  await box('Thẻ').check();
  await amount('Thẻ').fill('30000');
  await expect(amount('Chuyển khoản')).toHaveValue(/300\.000/);
  await box('Tiền mặt').uncheck();
  await expect(amount('Tiền mặt')).toHaveValue('');
  await expect(amount('Chuyển khoản')).toHaveValue(/400\.000/);
  await expect(dialog(page).getByText('Đã khớp')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog(page)).toHaveCount(0);
  await page.keyboard.press('F9');
  await expect(box('Chuyển khoản')).toBeChecked();
  await expect(amount('Chuyển khoản')).toHaveValue(/430\.000/);
  for (const m of ['Tiền mặt', 'Thẻ', 'Chuyển khoản QR']) { await expect(box(m)).not.toBeChecked(); await expect(amount(m)).toHaveValue(''); }
});

test('hộp QR: bấm ra ngoài không đóng; mã hết hạn vẫn bấm được Đã thanh toán khi tiền đã về', async ({ page }) => {
  await open(page, 'QRNGOAI');
  await scan(page, HANG.sua.barcode);
  await expect(page.getByTestId('total')).toContainText('430.000');
  await page.getByLabel('Hình thức TT').selectOption('QR');
  await page.getByRole('button', { name: 'Thanh toán', exact: true }).click();
  await expect(page.getByTestId('qr')).toBeVisible();
  await page.mouse.click(5, 400);
  await expect(page.getByTestId('qr')).toBeVisible();
  await query(`UPDATE kiot_sale SET qr_expires_at = now() - interval '1 minute' WHERE quay_id = (SELECT id FROM kiot_quay WHERE code = 'QRNGOAI') AND sale_status = 'awaiting_payment'`);
  await expect(page.getByTestId('qr-status')).toContainText('Mã đã hết hạn');
  await dialog(page).getByRole('button', { name: 'Đã thanh toán', exact: true }).click();
  await dialog(page).getByRole('button', { name: 'Xác nhận đã nhận tiền', exact: true }).click();
  await expect(receipt(page).getByTestId('receipt-total')).toContainText('430.000');
});
