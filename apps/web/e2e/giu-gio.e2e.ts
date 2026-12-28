// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 06:57 PM Johnny Chu - Chu Hoàng Anh] L1-KIEM-GIA0 — E2E giữ giỏ trên máy: việc tạo từ màn khác không đè giỏ đã lưu; trình duyệt chặn lưu thì báo và vẫn bán được (cartPersistence.ts của OpenPOS).
import { expect, test } from '@playwright/test';
import { salesOf } from './csdl';
import { HANG, client, confirm, dialog, itemId, open, receipt, row, scan } from './mau';

test('mở máy ở màn khác rồi tạo hoá đơn đổi hàng: hoá đơn đang dở đã lưu còn nguyên, hoá đơn đổi là hoá đơn mới; tải lại vẫn đủ hai', async ({ page, request }) => {
  const post = await client(request), sale = await post('/api/v1/kiot/ban-hang', { quay: 'GIUGIO', lines: [{ line_key: 'a', item_id: await itemId(HANG.khan.sku), unit: 'Gói', qty: '2' }], payments: [{ method: 'TM', amount: '70000' }] });
  await open(page, 'GIUGIO', 'quan-ly@vi-du.test');
  await scan(page, HANG.sua.barcode);
  await expect(row(page, HANG.sua.name)).toHaveCount(1);
  await page.goto('about:blank');
  await page.goto(`/#/hoan-hang?don=${sale.sale_no}`); // giỏ chưa được nạp ở lần mở này
  await dialog(page).getByLabel(`Hoàn ${HANG.khan.name}`).fill('1');
  await dialog(page).getByLabel('Lý do').fill('đổi loại khác');
  await dialog(page).getByRole('button', { name: 'Đổi hàng' }).click();
  const doi = page.getByTestId('exchange-banner'), so = (n: number) => page.getByRole('button', { name: new RegExp(`^Hóa đơn ${n}`) });
  for (let i = 0; i < 2; i++) {
    await expect(doi).toContainText(`Đang đổi hàng cho phiếu ${sale.sale_no}`);
    await expect(so(2)).toHaveAttribute('aria-pressed', 'true');
    await so(1).click();
    await expect(row(page, HANG.sua.name)).toHaveCount(1);
    await expect(doi).toHaveCount(0);
    await so(2).click();
    await expect(doi).toBeVisible();
    if (i === 0) await page.reload();
  }
});

test('trình duyệt chặn lưu: báo tải lại sẽ mất giỏ, vẫn bán được một đơn', async ({ page }) => {
  await page.addInitScript(() => { IDBFactory.prototype.open = () => { throw new DOMException('bị chặn', 'SecurityError'); }; });
  await open(page, 'GIUGIOB');
  await scan(page, HANG.khan.barcode);
  await expect(row(page, HANG.khan.name)).toHaveCount(1);
  await expect(page.getByText('Trình duyệt không cho lưu giỏ: tải lại trang sẽ mất giỏ.')).toBeVisible();
  await page.keyboard.press('F7');
  await expect(confirm(page)).toBeEnabled();
  await page.keyboard.press('Enter');
  await expect(receipt(page)).toBeVisible();
  expect(await salesOf('GIUGIOB')).toHaveLength(1);
});
