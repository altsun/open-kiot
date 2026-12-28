// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 07:09 PM Johnny Chu - Chu Hoàng Anh] P5-NK — E2E nhật ký hoạt động trên API + PostgreSQL thật: bán, tìm khách, mở lại đơn, in ở quầy rồi xem đúng các việc đó trong Thiết lập.
import { expect, test } from '@playwright/test';
import { salesOf } from './csdl';
import { confirm, dialog, HANG, open, receipt, scan, spyPrint, vaoChiNhanh } from './mau';

test('thu ngân bán, in, mở lại đơn, tìm khách: nhật ký của chi nhánh có đủ, đúng số đơn, đúng người, lọc được', async ({ page }) => {
  const printed = await spyPrint(page);
  await open(page, 'QUYA');
  await scan(page, HANG.ao.barcode);
  await page.keyboard.press('F7');
  await confirm(page).click();
  await expect(receipt(page)).toBeVisible();
  await page.keyboard.press('p');
  await expect.poll(() => printed.length).toBe(1); // bấm Enter trước khi bill đọc xong thì hộp đóng, không in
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
  const muc = page.getByRole('region', { name: 'Nhật ký hoạt động' });
  await expect(muc.getByText('Mức tương tác').locator('..')).toContainText(/Rất tích cực|Đều đặn|Còn ít/);
  await expect(muc.getByText('Đơn gần nhất').locator('..')).toContainText(/\d\d:\d\d/);
  await expect(page.getByRole('group', { name: 'Mở phần mềm suốt ca' })).toContainText(/\/15 giờ trong ca/);
  const gio = page.getByRole('list', { name: /khung giờ/i }).getByRole('listitem');
  await expect(gio).toHaveCount(18); // 6h tới 23h
  await page.getByRole('combobox', { name: 'Loại thao tác' }).selectOption({ label: 'In hóa đơn' });
  await expect(line('Tạo đơn hàng')).toHaveCount(0);
  await expect(line('In hóa đơn').first()).toBeVisible();
  await page.getByRole('combobox', { name: 'Loại thao tác' }).selectOption('');
  await expect(line('Tạo đơn hàng').first()).toBeVisible();
  const ngay = (name: string) => page.locator('.bz-field').filter({ hasText: name }).getByRole('textbox');
  await ngay('Từ ngày').fill('01/01/2026');
  await expect(page.getByRole('table', { name: 'Từng ngày' }).getByRole('row')).toHaveCount(32); // quá dài thì còn 31 ngày gần nhất
  await expect(ngay('Từ ngày')).toHaveValue('01/01/2026');
  await ngay('Đến ngày').fill('03/01/2026');
  await expect(page.getByRole('table', { name: 'Từng ngày' }).getByRole('row')).toHaveCount(4);
  await expect(line('Tạo đơn hàng')).toHaveCount(0);
});

test('đăng nhập và đăng xuất đều có dòng nhật ký', async ({ page }) => {
  await open(page, 'QUYA');
  await page.getByRole('button', { name: 'Nhân viên phụ trách' }).click();
  await page.getByRole('button', { name: /Đăng xuất/ }).click();
  await expect(page.getByLabel('Mật khẩu')).toBeVisible();
  await open(page, 'QUYA', 'quan-ly@vi-du.test');
  await page.goto('/#/thiet-lap/nhat-ky');
  const log = page.getByRole('table', { name: 'Nhật ký chi tiết' });
  await expect(log.getByRole('row').filter({ hasText: 'Đăng xuất' }).first()).toContainText('Lan');
  await expect(log.getByRole('row').filter({ hasText: 'Đăng nhập' }).first()).toBeVisible();
});

// [2026-12-28 12:44 AM Johnny Chu - Chu Hoàng Anh] P5-QUET
test('xem tổng quan, xuất danh sách đơn: mỗi việc một dòng nhật ký đúng tên', async ({ page }) => {
  await open(page, 'QUYA');
  await scan(page, HANG.ao.barcode);
  await page.keyboard.press('F7');
  await confirm(page).click();
  await expect(receipt(page)).toBeVisible();
  await page.keyboard.press('Enter');
  await page.goto('/#/tong-quan');
  await vaoChiNhanh(page, 'CNQ', page.getByRole('region', { name: 'Khung giờ đông khách' }));
  await page.goto('/#/bao-cao/phieu');
  await vaoChiNhanh(page, 'CNQ', page.getByRole('table', { name: 'Tổng hợp bán hàng' }));
  const tep = page.waitForEvent('download'), gui = page.waitForResponse((r) => r.url().endsWith('/api/v1/kiot/nhat-ky') && (r.request().postData() ?? '').includes('report_export'));
  await page.getByRole('button', { name: 'Xuất Excel' }).click();
  await tep;
  expect((await gui).status()).toBe(200);
  await page.goto('/#/thiet-lap/nhat-ky');
  const log = page.getByRole('table', { name: 'Nhật ký chi tiết' });
  for (const viec of ['Xem tổng quan', 'Xuất báo cáo']) await expect(log.getByRole('row').filter({ hasText: viec }).first()).toContainText('Lan');
});
