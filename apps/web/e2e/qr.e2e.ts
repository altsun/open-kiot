// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 12:35 PM Johnny Chu - Chu Hoàng Anh] L1-QR — E2E đơn chờ chuyển khoản trên API + PostgreSQL thật: lập đơn chờ, xác nhận tiền về, hết hạn và gia hạn, đóng rồi mở lại ở màn Đơn hàng, huỷ trả hàng về kho.
import { expect, test, type Page } from '@playwright/test';
import { paymentsOf, query } from './csdl';
import { HANG, confirm, dialog, open, receipt, scan } from './mau';

const sales = (quay: string) => query(`SELECT s.sale_no, s.sale_status AS status, s.paid_total::text AS paid, s.qr_total::text AS qr, s.qr_status, s.qr_source, s.qr_note FROM kiot_sale s JOIN kiot_quay q ON q.id = s.quay_id AND q.tenant_id = s.tenant_id WHERE q.code = $1 ORDER BY s.id`, [quay]);
const onHand = async (sku: string) => Number((await query(`SELECT b.qty_base::text AS n FROM kiot_stock_balance b JOIN cc_items i ON i.id = b.item_id WHERE i.code = $1`, [sku]))[0]!.n);
const expire = (quay: string) => query(`UPDATE kiot_sale SET qr_expires_at = now() - interval '1 minute' WHERE quay_id = (SELECT id FROM kiot_quay WHERE code = $1) AND sale_status = 'awaiting_payment'`, [quay]);
const qr = (p: Page) => p.getByTestId('qr');
const button = (p: Page, name: string) => dialog(p).getByRole('button', { name, exact: true });
const payQr = async (p: Page, ...codes: string[]) => {
  await scan(p, ...codes);
  await expect(p.getByTestId('total')).not.toContainText('…');
  await p.getByLabel('Hình thức TT').selectOption('QR');
  await p.getByRole('button', { name: /^Thanh toán/ }).click();
  await expect(qr(p)).toBeVisible();
};

test('QR: lập đơn chờ, hết hạn, gia hạn, xác nhận đã nhận tiền kèm ghi chú; bấm đôi vẫn một khoản thu', async ({ page }) => {
  await open(page, 'QR');
  await payQr(page, HANG.sua.barcode);
  const [cho] = await sales('QR');
  expect(cho).toMatchObject({ status: 'awaiting_payment', paid: '0.00', qr: '430000.00', qr_status: 'waiting' });
  expect(await paymentsOf('QR')).toEqual([]);
  await expect(page.getByTestId('qr-amount')).toHaveText(/430\.000/);
  await expect(page.getByTestId('qr-content')).toHaveText(String(cho!.sale_no));
  await expect(page.getByTestId('qr-status')).toHaveText(/còn [45]:\d\d/);
  await expire('QR');
  await expect(page.getByTestId('qr-status')).toContainText('Mã đã hết hạn');
  await button(page, 'Gia hạn mã').click();
  await expect(page.getByTestId('qr-status')).toHaveText(/còn [45]:\d\d/);
  await button(page, 'Đã thanh toán').click();
  await dialog(page).getByLabel('Ghi chú xác nhận').fill('thấy giao dịch 14:05');
  await button(page, 'Xác nhận đã nhận tiền').dblclick();
  await expect(receipt(page)).toContainText('430.000');
  await expect(receipt(page)).toContainText('Chuyển khoản QR');
  expect(await sales('QR')).toMatchObject([{ status: 'confirmed', paid: '430000.00', qr_status: 'paid', qr_source: 'manual', qr_note: 'thấy giao dịch 14:05' }]);
  expect(await paymentsOf('QR')).toMatchObject([{ method: 'QR', amount: '430000.00' }]);
});

test('chia tiền có phần QR: đóng hộp thì đơn vẫn chờ, mở lại ở màn Đơn hàng; tiền được xác nhận ở máy khác thì hộp tự chốt', async ({ page, browser }) => {
  await open(page, 'QRCHIA');
  await scan(page, HANG.sua.barcode);
  await expect(page.getByTestId('total')).toContainText('430.000');
  await page.keyboard.press('F9');
  await dialog(page).getByLabel('Số tiền Tiền mặt').fill('130000');
  await dialog(page).getByRole('checkbox', { name: 'Chuyển khoản', exact: true }).uncheck();
  await dialog(page).getByLabel('Số tiền Chuyển khoản QR').fill('300000');
  await confirm(page).click();
  await expect(qr(page)).toContainText('Phần chuyển khoản 300.000 / tổng đơn 430.000');
  await button(page, 'Đóng').last().click();
  const [s] = await sales('QRCHIA');
  await expect(page.getByText(`Đơn ${s!.sale_no} vẫn chờ chuyển khoản, mở lại ở màn Đơn hàng.`)).toBeVisible();
  // máy khác mở lại đơn ở màn Đơn hàng
  const other = await (await browser.newContext()).newPage();
  await open(other, 'QRCHIA', 'minh@vi-du.test');
  await other.getByRole('link', { name: 'Đơn hàng' }).click();
  await other.getByLabel('Trạng thái').selectOption('completed');
  await expect(other.getByText('Không có đơn nào trong khoảng lọc.')).toBeVisible();
  await other.getByLabel('Trạng thái').selectOption('awaiting_payment');
  const line = other.locator('.ks-orders tbody tr').filter({ hasText: String(s!.sale_no) });
  for (const x of ['Chờ QR', 'Tiền mặt + Chuyển khoản QR', '430.000', '130.000', '300.000', 'Lan']) await expect(line).toContainText(x);
  await line.click();
  await button(other, 'Mở lại QR').click();
  await expect(other.getByTestId('qr-amount')).toHaveText(/300\.000/);
  await page.getByRole('link', { name: 'Đơn hàng' }).click();
  await page.locator('.ks-orders tbody tr').filter({ hasText: String(s!.sale_no) }).click();
  await button(page, 'Mở lại QR').click();
  await button(page, 'Đã thanh toán').click();
  await button(page, 'Xác nhận đã nhận tiền').click();
  await expect(qr(other)).toHaveCount(0, { timeout: 10_000 });
  await expect(other.getByTestId('order-detail')).toContainText('Chuyển khoản QR');
  await expect(button(other, 'Mở lại QR')).toHaveCount(0);
  expect(await sales('QRCHIA')).toMatchObject([{ status: 'confirmed', paid: '430000.00' }]);
  await other.context().close();
});

test('huỷ đơn chờ: thu ngân không huỷ được, quản lý huỷ sau khi hỏi lại, hàng về kho, nhắc trả lại phần đã thu', async ({ page, browser }) => {
  const before = await onHand(HANG.binh.sku);
  await open(page, 'QRHUY');
  await payQr(page, HANG.binh.barcode);
  await expect(button(page, 'Huỷ đơn')).toBeDisabled();
  expect(await onHand(HANG.binh.sku)).toBe(before - 1);
  const boss = await (await browser.newContext()).newPage();
  await open(boss, 'QRHUY', 'quan-ly@vi-du.test');
  await scan(boss, HANG.sua.barcode);
  await expect(boss.getByTestId('total')).toContainText('430.000');
  await boss.keyboard.press('F9');
  await dialog(boss).getByLabel('Số tiền Tiền mặt').fill('30000');
  await dialog(boss).getByRole('checkbox', { name: 'Chuyển khoản', exact: true }).uncheck();
  await dialog(boss).getByLabel('Số tiền Chuyển khoản QR').fill('400000');
  await confirm(boss).click();
  await button(boss, 'Huỷ đơn').click();
  await expect(boss.getByText('Phải trả lại khách 30.000 đã thu.')).toBeVisible();
  await boss.getByRole('button', { name: 'Huỷ đơn', exact: true }).last().click();
  await expect(boss.getByRole('status').filter({ hasText: 'Trả lại khách 30.000' })).toBeVisible();
  // huỷ đơn của thu ngân từ màn Đơn hàng: hộp đang mở ở máy thu ngân tự đóng
  const [first] = await sales('QRHUY');
  await boss.getByRole('link', { name: 'Đơn hàng' }).click();
  await boss.locator('.ks-orders tbody tr').filter({ hasText: String(first!.sale_no) }).click();
  await button(boss, 'Mở lại QR').click();
  await button(boss, 'Huỷ đơn').click();
  await boss.getByRole('button', { name: 'Huỷ đơn', exact: true }).last().click();
  await expect(boss.getByTestId('order-detail')).toContainText('Đã huỷ');
  await expect(page.getByText(`Đã huỷ đơn ${first!.sale_no}, hàng đã về kho.`)).toBeVisible({ timeout: 10_000 });
  expect((await sales('QRHUY')).map((x) => x.status)).toEqual(['voided', 'voided']);
  expect(await onHand(HANG.binh.sku)).toBe(before);
  await boss.context().close();
});
