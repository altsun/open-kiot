// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 10:35 PM Johnny Chu - Chu Hoàng Anh] L1-DON-DA-GHI — E2E: máy chủ báo khoá của lần trả tiền này đã có đơn. Đơn là đơn thật trong PostgreSQL; riêng câu trả lời 409 do ca này dựng vì phần nhận đơn gửi bù ở máy chủ chưa có.
import { expect, test } from '@playwright/test';
import { salesOf } from './csdl';
import { HANG, confirm, open, receipt, row, scan } from './mau';

test('khoá đã có đơn: mở đúng đơn đã ghi, giỏ trống, không trả tiền lần hai; chưa đọc được đơn thì giỏ vẫn khoá', async ({ page }) => {
  await open(page, 'DAGHI');
  let hong = true, gui = 0;
  await page.route('**/api/v1/kiot/ban-hang', async (route) => {
    if (route.request().method() !== 'POST') return route.continue();
    gui++;
    const d = (await (await route.fetch()).json()).data as { sale_id: string; sale_no: string };
    await route.fulfill({ status: 409, json: { ok: false, error: { code: 'CONFLICT', message: `Đơn ${d.sale_no} đã được ghi`, details: { code: 'SALE_ALREADY_RECORDED', sale_id: d.sale_id, sale_no: d.sale_no } } } });
  });
  await page.route(/\/api\/v1\/kiot\/ban-hang\/kiot(\.|%2E)sale/, (route) => (hong ? route.abort('connectionreset') : route.continue()));
  await scan(page, HANG.khan.barcode);
  await expect(page.getByTestId('total')).toContainText('35.000');
  await page.keyboard.press('F7');
  await expect(confirm(page)).toBeEnabled();
  await page.keyboard.press('Enter');
  await expect(page.getByText('Chưa rõ đơn đã tạo hay chưa')).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole('button', { name: 'Thanh toán', exact: true })).toBeDisabled();
  await expect(receipt(page)).toHaveCount(0);
  hong = false;
  await page.getByRole('button', { name: 'Gửi lại', exact: true }).click();
  await expect(receipt(page).getByTestId('receipt-total')).toContainText('35.000');
  const [don, ...them] = await salesOf('DAGHI');
  expect([them.length, gui > 1]).toEqual([0, true]);
  await expect(receipt(page)).toContainText(String((don as { sale_no: string }).sale_no));
  await page.keyboard.press('Enter');
  await expect(receipt(page)).toHaveCount(0);
  await expect(row(page, HANG.khan.name)).toHaveCount(0);
});
