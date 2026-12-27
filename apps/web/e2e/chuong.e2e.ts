// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 08:21 PM Johnny Chu - Chu Hoàng Anh] P5-NHAC — E2E chuông ở máy bán. Dòng nhắc chèn thẳng vào bảng của lõi vì E2E không chờ tới giờ; việc đếm và tạo dòng nhắc kiểm ở apps/api/test/hoa-don-nhac.test.ts.
import { expect, test } from '@playwright/test';
import { query } from './csdl';
import { HANG, open, row, scan } from './mau';

const xoa = () => query(`DELETE FROM notifications WHERE source = 'kiot.einvoice-reminder'`);
test.beforeAll(async () => {
  await xoa();
  await query(`INSERT INTO notifications (tenant_id, source, audience_permission, title, body, link) SELECT id, 'kiot.einvoice-reminder', 'kiot:hoa-don-lap', 'Còn 3 chứng từ hôm nay chưa có hoá đơn (1 lỗi, 2 chưa gửi)', 'Lúc 9 giờ · CNQ: 1 lỗi, 2 chưa gửi', '/gui-thue' FROM tenants WHERE code = 'e2e'`);
});
test.afterAll(xoa);

test('chuông báo chứng từ chưa có hoá đơn: bấm thì sang màn Gửi thuế, hết đếm; giỏ đang làm còn nguyên', async ({ page }) => {
  await open(page, 'QUYA');
  await scan(page, HANG.ao.barcode);
  await expect(row(page, HANG.ao.name)).toBeVisible();
  const chuong = page.getByRole('button', { name: /^Thông báo/ });
  await expect(chuong).toHaveText(/1$/);
  await chuong.click();
  await page.getByRole('button', { name: /Còn 3 chứng từ hôm nay chưa có hoá đơn/ }).click();
  await expect(page).toHaveURL(/#\/gui-thue$/);
  await expect(chuong).toHaveAccessibleName('Thông báo — 0 chưa đọc');
  await page.goto('/#/ban-hang');
  await expect(row(page, HANG.ao.name)).toBeVisible();
});
