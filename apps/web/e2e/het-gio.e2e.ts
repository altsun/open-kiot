// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 03:17 AM Johnny Chu - Chu Hoàng Anh] L1-HET-GIO — E2E: máy chủ nhận mà không trả lời tới hết giờ chờ (khác với đứt mạng: trình duyệt ném DOMException có code là số).
import { expect, test, type Page } from '@playwright/test';
import { HANG, confirm, loseReplies, open, receipt, scan } from './mau';
import { salesOf } from './csdl';

/** Giữ nguyên cách hết giờ của trình duyệt, chỉ rút ngắn 10 lần để khỏi chờ bốn lượt gửi. Đặt ngay trước khi gửi, lượt đọc trước đó vẫn đủ giờ. */
const choNgan = (p: Page) => p.evaluate(() => { const goc = AbortSignal.timeout.bind(AbortSignal); AbortSignal.timeout = (ms) => goc(ms / 10); });

test('mở màn mà máy chủ không trả lời: báo mất kết nối có nút Thử lại, không hỏng cả màn; có mạng lại thì vào được', async ({ page }) => {
  await open(page, 'KHUNG');
  await page.route('**/api/v1/kiot/quay-cua-toi', () => undefined);
  await page.goto('about:blank');
  await page.goto('/#/don-hang');
  await expect(page.getByText('Mất kết nối máy chủ')).toBeVisible({ timeout: 20_000 }); // hạn thật của lượt đọc là 10 giây
  await expect(page.locator('.kiot-crash')).toHaveCount(0);
  await page.unroute('**/api/v1/kiot/quay-cua-toi');
  await page.getByRole('button', { name: 'Thử lại' }).click();
  await expect(page.getByRole('combobox', { name: 'Quầy', exact: true })).toHaveValue('KHUNG');
});

test('thu tiền mà cả bốn lần gửi đều hết giờ: báo chưa rõ đơn đã tạo hay chưa, giỏ khoá; Gửi lại ra đúng một đơn', async ({ page }) => {
  await open(page, 'HETGIO');
  await scan(page, HANG.khan.barcode);
  const net = await loseReplies(page, 4, true);
  await page.keyboard.press('F7');
  await expect(confirm(page)).toBeEnabled();
  await choNgan(page);
  await page.keyboard.press('Enter');
  await expect(page.getByText('Chưa rõ đơn đã tạo hay chưa')).toBeVisible({ timeout: 25_000 });
  await expect(page.locator('.kiot-crash')).toHaveCount(0);
  expect(net.processed).toBe(4);
  await page.getByRole('button', { name: 'Gửi lại' }).click();
  await expect(receipt(page)).toBeVisible();
  expect(await salesOf('HETGIO')).toHaveLength(1);
});
