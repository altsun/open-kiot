// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 01:57 AM Johnny Chu - Chu Hoàng Anh] L1-LECH-GIO — E2E máy bán chạy nhanh 1 giờ so với máy chủ thật: có dải cảnh báo, mã QR vẫn đếm đúng hạn; giờ đúng thì không có dải nào.
import { expect, test } from '@playwright/test';
import { query } from './csdl';
import { HANG, open, scan } from './mau';

const CHAM = 'Giờ máy chủ chậm 60 phút so với giờ máy này: báo kỹ thuật chỉnh giờ (NTP). Hạn mã QR tính theo giờ máy chủ.';

test('máy bán nhanh 1 giờ: cảnh báo ở màn bán và hộp QR, mã còn hạn theo giờ máy chủ; hết hạn thật thì vẫn báo hết hạn', async ({ page }) => {
  await page.addInitScript(() => { const that = Date.now.bind(Date); Date.now = () => that() + 3_600_000; });
  await open(page, 'QRGIO');
  await expect(page.getByTestId('clock')).toHaveText(CHAM);
  await scan(page, HANG.khan.barcode);
  await expect(page.getByTestId('total')).toContainText('35.000');
  await page.keyboard.press('F8');
  await expect(page.getByTestId('qr').getByTestId('clock')).toHaveText(CHAM);
  await expect(page.getByTestId('qr-status')).toHaveText(/còn [45]:\d\d/);
  await query("UPDATE kiot_sale SET qr_expires_at = now() - interval '1 minute' WHERE quay_id = (SELECT id FROM kiot_quay WHERE code = 'QRGIO') AND sale_status = 'awaiting_payment'");
  await expect(page.getByTestId('qr-status')).toContainText('Mã đã hết hạn');
});

test('giờ máy bán đúng: không có dải cảnh báo', async ({ page }) => {
  await open(page, 'QRGIO');
  await scan(page, HANG.khan.barcode);
  await expect(page.getByTestId('total')).toContainText('35.000');
  await expect(page.getByTestId('clock')).toHaveCount(0);
});
