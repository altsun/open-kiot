// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 11:46 AM Johnny Chu - Chu Hoàng Anh] P3-2 — E2E thao tác thu ngân trên API thật: nhiều hoá đơn, sửa dòng, bảng tìm hàng, đứt mạng kéo dài. Hành vi đối chiếu open-pos@104b3075:react/src/features/{cart,sale}.
import { expect, test } from '@playwright/test';
import { salesOf } from './csdl';
import { HANG, confirm, dialog, loseReplies, open, receipt, row, scan, search, spy } from './mau';

const qtyOf = (r: ReturnType<typeof row>) => r.getByLabel(/^Số lượng/);

test('nhiều hoá đơn: thêm tối đa 10, số nhỏ nhất còn trống, đóng và xoá giỏ phải hỏi', async ({ page }) => {
  await open(page, 'HOADON');
  const tabs = page.locator('.ks-tab'), them = page.getByRole('button', { name: 'Thêm hoá đơn' });
  await expect(page.getByRole('button', { name: /^Đóng hoá đơn/ })).toHaveCount(0);
  await scan(page, HANG.sua.barcode, HANG.khan.barcode);
  await expect(tabs.first()).toContainText('Hóa đơn 1 (2)');
  for (let i = 2; i <= 10; i++) await them.click();
  await expect(tabs).toHaveCount(10);
  await expect(them).toBeDisabled();
  await expect(them).toHaveAttribute('title', 'Tối đa 10 hoá đơn');
  await page.getByRole('button', { name: 'Đóng hoá đơn 4' }).click(); // trống: đóng ngay
  await expect(tabs).toHaveCount(9);
  await them.click();
  await expect(tabs.nth(3)).toContainText('Hóa đơn 4');
  await expect(tabs.nth(3)).toHaveAttribute('data-active', 'true');
  await page.getByRole('button', { name: /^Hóa đơn 1 / }).click();
  await expect(row(page, HANG.khan.name)).toBeVisible();
  await page.getByRole('button', { name: 'Đóng hoá đơn 1', exact: true }).click();
  await expect(page.getByText('Hoá đơn 1 đang có 2 dòng hàng. Thao tác này không hoàn tác được.')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(tabs).toHaveCount(10);
  await page.getByRole('button', { name: 'Xóa giỏ' }).click();
  await page.getByRole('button', { name: 'Xoá giỏ', exact: true }).click();
  await expect(tabs.first()).toHaveText(/^Hóa đơn 1×?$/);
  await expect(page.locator('.ks-lines tbody tr')).toHaveCount(0);
});

test('sửa dòng: bớt không dưới 1, thêm, gõ số, đổi ĐVT theo giá ĐVT, dòng vượt tồn tô đỏ, xoá dòng', async ({ page }) => {
  await open(page, 'DONG');
  await scan(page, HANG.loc.barcode);
  const r = row(page, HANG.loc.name), bot = r.getByRole('button', { name: /^Giảm/ }), them = r.getByRole('button', { name: /^Tăng/ });
  await expect(page.getByTestId('total')).toContainText('8.000');
  await expect(bot).toBeDisabled();
  await them.click(); await them.click();
  await expect(qtyOf(r)).toHaveValue('3');
  await bot.click();
  await expect(qtyOf(r)).toHaveValue('2');
  for (const sai of ['0', '-3', 'abc']) { await qtyOf(r).fill(sai); await qtyOf(r).press('Enter'); await expect(qtyOf(r)).toHaveValue('2'); }
  await r.getByLabel(/^Đơn vị tính/).selectOption('Lốc');
  await expect(qtyOf(r)).toHaveValue('2');
  await expect(page.getByTestId('total')).toContainText('60.000');
  await expect(r).not.toHaveAttribute('data-bad', 'true');
  await qtyOf(r).fill('3'); await qtyOf(r).press('Enter'); // 3 lốc = 12 hộp > tồn 10
  await expect(r).toHaveAttribute('data-bad', 'true');
  await expect(page.getByTestId('total')).toContainText('90.000');
  // hoá đơn khác thấy phần đang bị giữ
  await qtyOf(r).fill('1'); await qtyOf(r).press('Enter');
  await page.getByRole('button', { name: 'Thêm hoá đơn' }).click();
  await scan(page, HANG.loc.barcode);
  await expect(r).toContainText('6(−4)');
  await r.getByRole('button', { name: /^Bỏ/ }).click();
  await expect(page.locator('.ks-lines tbody tr')).toHaveCount(0);
});

test('bảng tìm hàng: F2, mũi tên vòng quanh, Enter, Esc, chọn nhiều, bấm đúp, thoát', async ({ page }) => {
  await open(page, 'BANG');
  const rows = page.locator('#ks-found tbody tr'), lines = page.locator('.ks-lines tbody tr'), on = page.locator('#ks-found tr[aria-selected="true"]');
  await page.getByRole('button', { name: 'Thêm hoá đơn' }).focus();
  await page.keyboard.press('F2');
  await expect(search(page)).toBeFocused();
  await search(page).fill('89300000000'); await expect(rows).toHaveCount(9);
  await expect(page.locator('#ks-found thead th')).toHaveText(['STT', 'Mã hàng', 'Tên hàng', 'ĐVT', 'Tồn kho bán', 'Đơn giá', 'Ghi chú']);
  await expect(rows.filter({ hasText: HANG.het.name })).toContainText('Hết hàng');
  await page.keyboard.press('ArrowUp'); await expect(on.locator('td').first()).toHaveText('9');
  await page.keyboard.press('ArrowDown'); await expect(on.locator('td').first()).toHaveText('1');
  await page.keyboard.press('Escape'); await expect(rows).toHaveCount(0);
  const tim = async () => { await search(page).fill('89300000000'); await expect(rows).toHaveCount(9); };
  await tim();
  await rows.filter({ hasText: HANG.ta.name }).hover();
  await page.keyboard.press('Enter');
  await expect(lines).toHaveCount(1); await expect(row(page, HANG.ta.name)).toBeVisible(); await expect(rows).toHaveCount(0);
  await tim();
  const chon = page.getByRole('button', { name: 'Chọn', exact: true });
  await expect(chon).toBeDisabled();
  await rows.filter({ hasText: HANG.sua.name }).click(); await rows.filter({ hasText: HANG.khan.name }).click(); await rows.filter({ hasText: HANG.khan.name }).click({ delay: 600 });
  await chon.click();
  await expect(lines).toHaveCount(2); await expect(rows).toHaveCount(9);
  await rows.filter({ hasText: HANG.khan.name }).click();
  await page.getByRole('button', { name: 'Chọn và thoát' }).click();
  await expect(lines).toHaveCount(3); await expect(rows).toHaveCount(0);
  await tim();
  await rows.filter({ hasText: HANG.binh.name }).dblclick();
  await expect(lines).toHaveCount(4); await expect(rows).toHaveCount(0);
  await expect(qtyOf(row(page, HANG.binh.name))).toHaveValue('1');
  await tim();
  await page.getByRole('button', { name: 'Thoát', exact: true }).click();
  await expect(rows).toHaveCount(0); await expect(search(page)).toHaveValue('');
});

test('đứt mạng kéo dài: tự gửi lại ba lần rồi chờ Gửi lại; bán hoá đơn khác trong lúc chờ; không sinh đơn thừa', async ({ page }) => {
  await open(page, 'DUTMAI');
  const sent = spy(page);
  await loseReplies(page, 4);
  await scan(page, HANG.binh.barcode);
  await page.keyboard.press('F7');
  await expect(dialog(page)).toContainText('Khách phải trả');
  await expect(confirm(page)).toBeEnabled();
  await page.keyboard.press('Enter');
  await expect(page.getByText(/Mạng chập chờn, gửi lại lần/)).toBeVisible();
  await expect(page.getByText('Chưa rõ đơn đã tạo hay chưa')).toBeVisible({ timeout: 15_000 });
  expect(sent).toHaveLength(4);
  expect(new Set(sent.map((x) => x.key + x.body)).size).toBe(1);
  await expect(page.getByRole('button', { name: 'Thanh toán', exact: true })).toBeDisabled();
  await expect(row(page, HANG.binh.name).getByRole('button', { name: /^Tăng/ })).toBeDisabled();
  await page.getByRole('button', { name: 'Mở hoá đơn khác (+)' }).click();
  await scan(page, HANG.khan.barcode);
  await page.keyboard.press('F7');
  await expect(confirm(page)).toBeEnabled();
  await page.keyboard.press('Enter');
  await expect(receipt(page).getByTestId('receipt-total')).toContainText('35.000');
  await page.keyboard.press('Enter');
  await page.getByRole('button', { name: /^Hóa đơn 1 / }).click();
  await page.getByRole('button', { name: 'Gửi lại' }).click();
  await expect(receipt(page).getByTestId('receipt-total')).toContainText('189.000');
  expect((await salesOf('DUTMAI')).map((x) => x.total)).toEqual(['189000.00', '35000.00']);
});
