// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 07:09 PM Johnny Chu - Chu Hoàng Anh] P5-NK — E2E nhật ký hoạt động trên API + PostgreSQL thật: bán, tìm khách, mở lại đơn, in ở quầy rồi xem đúng các việc đó trong Thiết lập.
import { expect, test } from '@playwright/test';
import { salesOf } from './csdl';
import { confirm, dialog, HANG, open, receipt, scan, spyPrint } from './mau';

test('thu ngân bán, in, mở lại đơn, tìm khách: nhật ký của chi nhánh có đủ, đúng số đơn, đúng người, lọc được', async ({ page }) => {
  await spyPrint(page);
  await open(page, 'QUYA');
  await scan(page, HANG.ao.barcode);
  await page.keyboard.press('F7');
  await confirm(page).click();
  await expect(receipt(page)).toBeVisible();
  await page.keyboard.press('p');
  await page.keyboard.press('Enter');
  await expect(dialog(page)).toHaveCount(0);
  const no = String((await salesOf('QUYA')).at(-1)!.sale_no);
  await page.getByPlaceholder('Gõ tên hoặc SĐT khách hàng').fill('hoa');
  await expect(page.getByText('Chị Hoa').first()).toBeVisible();
  await page.goto('/#/don-hang');
  const sent = page.waitForResponse((r) => r.request().method() === 'POST' && r.url().endsWith('/api/v1/kiot/nhat-ky') && (r.request().postData() ?? '').includes('order_reopen'));
  await page.getByRole('cell', { name: no }).first().click();
  await expect(dialog(page)).toBeVisible();
  expect((await sent).status()).toBe(200);

  await page.goto('/#/thiet-lap/nhat-ky');
  const log = page.getByRole('table', { name: 'Nhật ký chi tiết' }), line = (action: string) => log.getByRole('row').filter({ hasText: action });
  await expect(line('Tạo đơn hàng').filter({ hasText: no })).toContainText('Lan');
  await expect(line('Mở lại đơn cũ').filter({ hasText: no })).toContainText('Máy tính');
  await expect(line('In hóa đơn').first()).toBeVisible();
  await expect(line('Tìm kiếm khách hàng').first()).toBeVisible();
  await expect(line('Đăng nhập').first()).toBeVisible();
  await expect(page.getByRole('group', { name: 'Mục tiêu hôm nay' })).toContainText(/Hôm nay [1-9]\d* đơn/);
  await expect(page.getByRole('table', { name: 'Từng ngày' }).getByRole('row')).toHaveCount(32);
  await expect(page.getByRole('table', { name: 'Các chi nhánh đang hoạt động' }).getByRole('row').filter({ hasText: 'Chi nhánh mình' })).toContainText('CNQ');
  await page.screenshot({ path: 'output/e2e/nhat-ky.png', fullPage: true });
  await page.getByRole('combobox', { name: 'Loại thao tác' }).selectOption({ label: 'In hóa đơn' });
  await expect(line('Tạo đơn hàng')).toHaveCount(0);
  await expect(line('In hóa đơn').first()).toBeVisible();
});
