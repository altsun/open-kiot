// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 11:20 AM Johnny Chu - Chu Hoàng Anh] P3-2 — E2E màn bán React trên API + PostgreSQL thật, không mock: tiền mặt, bấm đôi, tải lại khi đang gửi, đứt mạng, chia tiền, khôi phục giỏ, đổi giá, thiếu tồn, hàng chưa bán được.
//   Số đơn luôn đếm ở CSDL.
import { expect, test } from '@playwright/test';
import { paymentsOf, query, salesOf } from './csdl';
import { HANG, confirm, dialog, loseReplies, open, receipt, row, scan, search, spy } from './mau';

test('bán tiền mặt: quét mã, F7, khách đưa 500.000, thối 70.000, một đơn trong CSDL', async ({ page }) => {
  await open(page, 'TIEN');
  await expect(page.getByTestId('shift')).toHaveValue('Chưa mở ca');
  await scan(page, HANG.sua.barcode);
  await expect(page.getByTestId('total')).toContainText('430.000');
  await page.keyboard.press('F7');
  await expect(page.getByLabel('Hình thức TT')).toHaveValue('TM');
  await dialog(page).getByLabel('Khách đưa').fill('500000');
  await expect(dialog(page).getByTestId('change')).toContainText('70.000');
  await page.keyboard.press('Enter');
  await expect(receipt(page).getByTestId('receipt-change')).toContainText('70.000');
  await expect(receipt(page).getByTestId('receipt-total')).toContainText('430.000');
  const sales = await salesOf('TIEN');
  expect(sales).toMatchObject([{ total: '430000.00' }]);
  await expect(dialog(page)).toContainText(String(sales[0]!.sale_no));
  expect(await paymentsOf('TIEN')).toEqual([{ method: 'TM', amount: '430000.00', tendered: '500000.00' }]);
  // Enter = bán đơn mới: giỏ trống, hình thức lại chưa chọn
  await page.keyboard.press('Enter');
  await expect(dialog(page)).toHaveCount(0);
  await expect(page.getByText('Giỏ hàng trống').first()).toBeVisible();
  await expect(page.getByLabel('Hình thức TT')).toHaveValue('');
  await expect(search(page)).toBeFocused();
});

test('chưa chọn hình thức thì nút Thanh toán nhắc chọn, không mở hộp', async ({ page }) => {
  await open(page, 'TIEN');
  await scan(page, HANG.khan.barcode);
  await page.getByRole('button', { name: 'Thanh toán', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText('Chọn hình thức thanh toán');
  await expect(page.getByLabel('Hình thức TT')).toBeFocused();
  await expect(page.getByLabel('Hình thức TT')).toHaveAttribute('aria-invalid', 'true');
  await expect(page.getByLabel('Hình thức TT')).toHaveCSS('animation-name', 'ks-missing');
  await expect(dialog(page)).toHaveCount(0);
});

test('bấm đôi Xác nhận và Enter dồn dập: một lần gửi, một đơn', async ({ page }) => {
  await open(page, 'BAMDOI');
  const sent = spy(page);
  await scan(page, HANG.ta.barcode);
  await page.keyboard.press('F7');
  await expect(confirm(page)).toBeEnabled();
  await confirm(page).evaluate((b: HTMLButtonElement) => { b.click(); b.click(); b.form?.requestSubmit(); });
  await expect(receipt(page)).toBeVisible();
  expect(sent).toHaveLength(1);
  expect(await salesOf('BAMDOI')).toHaveLength(1);
});

test('tải lại trang khi đang xác nhận: Gửi lại dùng đúng khoá và nội dung cũ, vẫn một đơn', async ({ page }) => {
  await open(page, 'TAILAI');
  const sent = spy(page);
  const net = await loseReplies(page, 1, true);
  await scan(page, HANG.sua.barcode, HANG.khan.barcode);
  await expect(page.getByTestId('total')).toContainText('465.000');
  await page.keyboard.press('F7');
  await expect(confirm(page)).toBeEnabled();
  await page.keyboard.press('Enter');
  await expect.poll(() => net.processed).toBe(1);
  await page.reload();
  await expect(page.getByText('Chưa rõ đơn đã tạo hay chưa')).toBeVisible();
  // giỏ đang khoá: quét thêm không vào
  await scan(page, HANG.ta.barcode);
  await expect(page.getByRole('alert').filter({ hasText: 'chưa thêm hàng được' })).toBeVisible();
  await expect(page.locator('.ks-lines tbody tr')).toHaveCount(2);
  await page.getByRole('button', { name: 'Gửi lại' }).click();
  await expect(receipt(page).getByTestId('receipt-total')).toContainText('465.000');
  expect(sent).toHaveLength(2);
  expect(sent[0]!.key).toMatch(/^[0-9a-f]{32}$/);
  expect(sent[1]).toEqual(sent[0]);
  expect(await salesOf('TAILAI')).toHaveLength(1);
});

test('đứt mạng sau khi máy chủ đã ghi: tự gửi lại cùng khoá, một đơn; bán đơn sau là khoá mới', async ({ page }) => {
  await open(page, 'MATMANG');
  const sent = spy(page);
  await loseReplies(page, 2);
  await scan(page, HANG.binh.barcode);
  await page.keyboard.press('F7');
  await expect(confirm(page)).toBeEnabled();
  await page.keyboard.press('Enter');
  await expect(receipt(page)).toBeVisible();
  await expect(receipt(page)).toContainText('Gửi 3 lần');
  expect(new Set(sent.map((x) => x.key)).size).toBe(1);
  expect(await salesOf('MATMANG')).toHaveLength(1);
  await page.keyboard.press('Enter');
  await scan(page, HANG.binh.barcode);
  await page.keyboard.press('F7');
  await expect(confirm(page)).toBeEnabled();
  await page.keyboard.press('Enter');
  await expect(receipt(page)).toBeVisible();
  expect(new Set(sent.map((x) => x.key)).size).toBe(2);
  expect(await salesOf('MATMANG')).toHaveLength(2);
});

test('đa hình thức: tiền mặt 230.000 (đưa 250.000) + chuyển khoản tự dồn 200.000', async ({ page }) => {
  await open(page, 'CHIA');
  await scan(page, HANG.sua.barcode);
  await expect(page.getByTestId('total')).toContainText('430.000');
  await page.keyboard.press('F9');
  await dialog(page).getByLabel('Số tiền Tiền mặt').fill('230000');
  await expect(dialog(page).getByLabel('Số tiền Chuyển khoản', { exact: true })).toHaveValue(/200\.000/);
  await expect(dialog(page).getByText('Đã khớp')).toBeVisible();
  // lệch thì không cho xác nhận: thừa, rồi thiếu, rồi khớp lại
  await dialog(page).getByLabel('Số tiền Chuyển khoản', { exact: true }).fill('300000');
  await expect(dialog(page).locator('.ks-left-over')).toHaveText(/Thừa 100\.000/);
  await expect(confirm(page)).toBeDisabled();
  await dialog(page).getByLabel('Số tiền Chuyển khoản', { exact: true }).fill('150000');
  await expect(dialog(page).locator('.ks-left-over')).toHaveText(/thiếu 50\.000/i);
  await expect(confirm(page)).toBeDisabled();
  await dialog(page).getByLabel('Số tiền Chuyển khoản', { exact: true }).fill('200000');
  await expect(dialog(page).getByText('Đã khớp')).toBeVisible();
  await dialog(page).getByLabel('Khách đưa').fill('250000');
  await confirm(page).click();
  await expect(receipt(page).getByTestId('receipt-change')).toContainText('20.000');
  expect(await salesOf('CHIA')).toHaveLength(1);
  expect(await paymentsOf('CHIA')).toEqual([{ method: 'TM', amount: '230000.00', tendered: '250000.00' }, { method: 'CK', amount: '200000.00', tendered: null }]);
});

test('giỏ nhiều hoá đơn còn nguyên sau khi tải lại; người khác cùng máy không thấy', async ({ page }) => {
  await open(page, 'GIO');
  await scan(page, HANG.sua.barcode, HANG.sua.barcode, HANG.khan.barcode);
  await expect(row(page, HANG.sua.name).getByLabel(/^Số lượng/)).toHaveValue('2');
  await page.getByRole('button', { name: 'Thêm hoá đơn' }).click();
  await scan(page, HANG.ta.barcode);
  await expect(row(page, HANG.ta.name)).toBeVisible();
  await page.reload();
  await expect(row(page, HANG.ta.name)).toBeVisible();
  await page.getByRole('button', { name: /^Hóa đơn 1/ }).click();
  await expect(row(page, HANG.sua.name).getByLabel(/^Số lượng/)).toHaveValue('2');
  await expect(row(page, HANG.khan.name)).toBeVisible();
  await expect(page.getByTestId('total')).toContainText('895.000');
  await page.getByRole('button', { name: /Đăng xuất/ }).click();
  await open(page, 'GIO', 'minh@vi-du.test');
  await expect(page.getByText('Giỏ hàng trống').first()).toBeVisible();
  await expect(page.locator('.ks-tab')).toHaveCount(1);
  expect(await salesOf('GIO')).toHaveLength(0);
});

test('giá đổi giữa lúc thu tiền: báo tổng mới, không tạo đơn; thu lại là ý định mới', async ({ page }) => {
  await open(page, 'GIADOI');
  const sent = spy(page);
  await scan(page, HANG.binh.barcode);
  await page.keyboard.press('F7');
  await expect(confirm(page)).toBeEnabled();
  const doi = (tu: string, den: string) => query('UPDATE kiot_gia SET gia = $1 WHERE gia = $2::numeric', [den, tu]);
  await doi('189000', '199000');
  try {
    await page.keyboard.press('Enter');
    await expect(page.getByRole('alert').filter({ hasText: 'Giá vừa đổi, tổng mới là' })).toContainText('199.000');
    expect(await salesOf('GIADOI')).toHaveLength(0);
    await expect(page.getByTestId('total')).toContainText('199.000');
    await page.keyboard.press('F7');
    await expect(confirm(page)).toBeEnabled();
    await page.keyboard.press('Enter');
    await expect(receipt(page).getByTestId('receipt-total')).toContainText('199.000');
    expect(sent).toHaveLength(2);
    expect(sent[0]!.key).not.toBe(sent[1]!.key);
    expect(await salesOf('GIADOI')).toHaveLength(1);
  } finally { await doi('199000', '189000'); }
});

test('thiếu tồn: máy bán chặn khi giỏ đã lấy hết; máy chủ chặn khi quầy khác bán trước', async ({ page }) => {
  await open(page, 'THIEUTON');
  await scan(page, HANG.cuoi.barcode, HANG.cuoi.barcode, HANG.cuoi.barcode);
  await expect(page.getByRole('alert').filter({ hasText: 'Đã lấy hết tồn Xe đẩy vào giỏ (tồn 2): Hoá đơn 1 đang giữ 2.' })).toBeVisible();
  await expect(row(page, HANG.cuoi.name).getByLabel(/^Số lượng/)).toHaveValue('2');
  await page.keyboard.press('F7');
  await expect(confirm(page)).toBeEnabled();
  // quầy khác bán trong lúc hộp tiền đã mở: máy chủ chặn lúc chốt
  await query('UPDATE kiot_stock_balance SET qty_base = 1 WHERE item_id = (SELECT id FROM cc_items WHERE code = $1)', [HANG.cuoi.sku]);
  await page.keyboard.press('Enter');
  await expect(page.getByRole('alert').filter({ hasText: 'Không đủ tồn: Xe đẩy cần 2, tồn 1' })).toBeVisible();
  expect(await salesOf('THIEUTON')).toHaveLength(0);
  // giỏ mở lại để sửa
  await page.getByRole('button', { name: 'Giảm Xe đẩy' }).click();
  await expect(row(page, HANG.cuoi.name).getByLabel(/^Số lượng/)).toHaveValue('1');
});

test('hàng chưa khai thuế hoặc chưa có giá: báo chưa bán được, không vào giỏ; mã lạ báo không tìm thấy', async ({ page }) => {
  await open(page, 'CHUABAN');
  for (const [code, text] of [[HANG.chuaThue.barcode, 'chưa bán được: chưa khai thuế suất'], [HANG.chuaGia.barcode, 'chưa bán được: chưa có giá'], ['0000000000000', 'Không tìm thấy mã "0000000000000"']] as const) {
    await scan(page, code);
    await expect(page.getByRole('alert').filter({ hasText: text })).toBeVisible();
  }
  await expect(page.locator('.ks-lines tbody tr')).toHaveCount(0);
  await search(page).fill('Hàng mới');
  await expect(page.locator('#ks-found tbody tr')).toHaveCount(2);
  await expect(page.locator('#ks-found tbody tr').first()).toContainText('Chưa bán được');
});
