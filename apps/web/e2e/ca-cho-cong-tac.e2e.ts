// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-31 10:02 PM Johnny Chu - Chu Hoàng Anh] L1-CA-CHO — E2E bấm F7 khi màn chưa đọc được công tắc "bắt buộc mở ca": hộp trả tiền được mở (không chặn bán vì chưa đọc được), biết phải mở ca thì đóng lại và hiện hộp Mở ca. Giữ hẳn câu trả lời nên kết quả không tuỳ máy nhanh hay chậm.
import { expect, test } from '@playwright/test';
import { query } from './csdl';
import { HANG, confirm, dialog, open, row, scan } from './mau';

test('chưa mở ca: hộp Thanh toán mở lúc công tắc chưa về thì đóng lại và hiện hộp Mở ca; giỏ còn nguyên, không có đơn nào', async ({ page }) => {
  const rule = (v: string) => query("UPDATE tenants SET settings = jsonb_set(settings, '{kiot,require_shift}', to_jsonb($1::text)) WHERE code = 'e2e'", [v]);
  await rule('off');
  try {
    await open(page, 'CACHO');
    await scan(page, HANG.khan.barcode);
    await expect(row(page, HANG.khan.name)).toHaveCount(1);
    await rule('on');
    let release = () => {};
    const held = new Promise<void>((ok) => { release = ok; });
    await page.route('**/api/v1/kiot/cai-dat/ban-hang', async (r) => { await held; await r.continue(); });
    let sent = 0;
    page.on('request', (r) => { if (r.method() === 'POST' && r.url().endsWith('/api/v1/kiot/ban-hang')) sent++; });
    await page.getByRole('link', { name: 'Đơn hàng' }).click();
    await page.getByRole('link', { name: 'Bán hàng', exact: true }).click(); // màn bán dựng lại, hỏi lại công tắc
    await expect(page.getByTestId('total')).toContainText('35.000');
    await page.keyboard.press('F7');
    await expect(confirm(page)).toBeVisible();
    release();
    await expect(confirm(page)).toHaveCount(0);
    await expect(dialog(page).getByLabel('Tiền đầu ca')).toBeVisible();
    await expect(dialog(page)).toHaveCount(1);
    expect(sent).toBe(0);
    // [2027-01-01 03:28 AM Johnny Chu - Chu Hoàng Anh] CA-F7 — giữ câu trả lời "ca hiện tại" sau khi mở: F7 bấm liền tay vẫn phải ra hộp Thanh toán
    await page.route(/\/api\/v1\/kiot\/ca\?/, () => new Promise<void>(() => {}));
    await dialog(page).getByRole('button', { name: 'Mở ca', exact: true }).click();
    await expect(dialog(page)).toHaveCount(0);
    await expect(row(page, HANG.khan.name)).toHaveCount(1);
    await page.keyboard.press('F7');
    await expect(confirm(page)).toBeEnabled(); // mở ca xong thì thu tiền bình thường
  } finally { await rule('off'); }
});
