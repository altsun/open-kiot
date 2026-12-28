// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 06:16 PM Johnny Chu - Chu Hoàng Anh] L4-MENU-MOI — E2E menu đầu trang trên API thật: chấm "mới", mục trên thanh menu mở thành tab, ô số phiếu xuất.
import { expect, test, type Page } from '@playwright/test';
import { HANG, confirm, open, receipt, row, scan, search } from './mau';

const muc = (p: Page, ten: string) => p.getByRole('navigation').getByRole('link', { name: ten, exact: true });
const quanTri = (p: Page) => p.getByRole('button', { name: 'Quản trị', exact: true });
const cham = (p: Page, x: ReturnType<typeof muc>) => x.evaluate((e) => getComputedStyle(e, '::after').width);

test('mục mới đeo chấm, nhóm có mục mới bên trong cũng đeo; mở màn đó rồi thì hết, tải lại vẫn hết', async ({ page }) => {
  await open(page, 'MENUMOI', 'quan-ly@vi-du.test');
  await expect(muc(page, 'Đơn online')).toHaveAttribute('title', 'Mới');
  expect(await cham(page, muc(page, 'Đơn online'))).toBe('8px');
  await expect(muc(page, 'Đơn hàng')).not.toHaveAttribute('data-new');
  await expect(quanTri(page)).toHaveAttribute('title', 'Có mục mới');
  await muc(page, 'Đơn online').click();
  await expect(muc(page, 'Đơn online')).toHaveAttribute('aria-current', 'page');
  await expect(muc(page, 'Đơn online')).not.toHaveAttribute('data-new');
  await expect(quanTri(page)).toHaveAttribute('data-new'); // mục mới ở nhóm Quản trị chưa mở
  await quanTri(page).click();
  const khoQua = page.getByRole('link', { name: 'Kho quà', exact: true });
  await expect(khoQua).toHaveAttribute('title', 'Mới');
  await expect(page.getByRole('link', { name: 'Giá bán', exact: true })).not.toHaveAttribute('data-new');
  await khoQua.click();
  await expect(page.getByText('Quản trị cửa hàng')).toBeVisible();
  await page.goto('/#/ban-hang');
  await page.reload();
  await expect(search(page)).toBeFocused();
  for (const x of [muc(page, 'Đơn online'), quanTri(page)]) await expect(x).not.toHaveAttribute('data-new');
});

test('bấm mục trên thanh menu thì mở thành tab trên màn bán, giỏ hàng còn nguyên; bấm lại không mở trùng', async ({ page }) => {
  await open(page, 'MENUMOI');
  await scan(page, HANG.khan.barcode);
  await expect(row(page, HANG.khan.name)).toBeVisible();
  const tab = page.getByRole('tablist', { name: 'Trang đang mở' }).getByRole('tab'), co = await tab.count();
  await muc(page, 'Đơn hàng').click();
  await expect(tab).toHaveCount(co + 1);
  await expect(tab.filter({ hasText: 'Đơn hàng' })).toHaveAttribute('aria-selected', 'true');
  await muc(page, 'Đơn hàng').click();
  await expect(tab).toHaveCount(co + 1);
  await tab.filter({ hasText: 'Bán hàng' }).first().click();
  await expect(row(page, HANG.khan.name)).toBeVisible();
  await muc(page, 'Đơn hàng').click();
  await expect(tab.filter({ hasText: 'Đơn hàng' })).toHaveAttribute('aria-selected', 'true');
  await expect(tab).toHaveCount(co + 1);
});

test('ô Số phiếu xuất chỉ đọc, ghi "Cấp khi lưu"; lưu đơn thì phiếu có số thật, hoá đơn sau lại chờ cấp', async ({ page }) => {
  await open(page, 'MENUMOI');
  const so = page.getByLabel('Số phiếu xuất');
  await expect(so).toHaveValue('Cấp khi lưu');
  await expect(so).toHaveAttribute('readonly');
  await scan(page, HANG.khan.barcode);
  await expect(row(page, HANG.khan.name)).toBeVisible();
  await expect(so).toHaveValue('Cấp khi lưu');
  await page.keyboard.press('F7');
  await confirm(page).click();
  await expect(receipt(page)).toBeVisible();
  await expect(page.getByRole('dialog', { name: /^Đã chốt đơn \S*\d+$/ })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(so).toHaveValue('Cấp khi lưu');
});
