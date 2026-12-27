// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 03:38 PM Johnny Chu - Chu Hoàng Anh] L1-CHUYEN-TIEN — E2E màn Hoàn hàng: gõ mã đơn rồi bấm Hoàn / đổi.
import { expect, test } from '@playwright/test';
import { HANG, client, dialog, itemId, open } from './mau';

const QL = 'quan-ly@vi-du.test';

test('gõ mã đơn rồi bấm "Hoàn / đổi" thì mở hộp hoàn của đúng đơn đó; mã không có thì báo, không mở nhầm', async ({ page, request }) => {
  const post = await client(request);
  const sale = await post('/api/v1/kiot/ban-hang', { quay: 'TRADS', lines: [{ line_key: 'a', item_id: await itemId(HANG.khan.sku), unit: 'Gói', qty: '1' }], payments: [{ method: 'TM', amount: '35000' }] });
  await open(page, 'TRADS', QL);
  await page.getByRole('link', { name: 'Hoàn hàng' }).click();
  const code = page.getByLabel('Mã đơn', { exact: true }), go = page.getByRole('button', { name: 'Hoàn / đổi' });
  await expect(go).toBeDisabled();
  await code.fill('HD-KHONG-CO');
  await go.click();
  await expect(dialog(page)).toContainText('HD-KHONG-CO');
  await expect(dialog(page).getByRole('alert')).toBeVisible();
  await expect(dialog(page).getByRole('button', { name: 'Xác nhận hoàn' })).toHaveCount(0);
  await dialog(page).getByRole('button', { name: 'Đóng' }).last().click();
  await code.fill(` ${sale.sale_no!.toLowerCase()} `);
  await go.click();
  await expect(dialog(page)).toContainText(`Hoàn hàng đơn ${sale.sale_no}`);
  await expect(page.getByTestId('return').locator('tbody tr').filter({ hasText: HANG.khan.name })).toBeVisible();
  await expect(dialog(page).getByRole('button', { name: 'Đổi hàng' })).toBeVisible();
});
