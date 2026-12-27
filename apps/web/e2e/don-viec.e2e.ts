// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 01:26 AM Johnny Chu - Chu Hoàng Anh] L2-DON-VIEC — E2E việc làm thêm trên đơn đã lập: sửa ghi chú (kể cả khi mất trả lời), dấu đã in và lọc theo dấu, mã QR phần còn nợ không ghi khoản thu. API và CSDL thật.
import { expect, test, type Page } from '@playwright/test';
import { query } from './csdl';
import { client, dialog, HANG, itemId, KHACH, open } from './mau';

let owed = { sale_id: '', sale_no: '' }, plain = { sale_id: '', sale_no: '' };
const row = (p: Page, no: string) => p.locator('.ks-orders tbody tr').filter({ hasText: no });
const go = async (p: Page, no: string) => { await open(p, 'DVIEC'); await p.getByRole('link', { name: 'Đơn hàng' }).click(); await row(p, no).click(); await expect(dialog(p).getByTestId('order-detail')).toBeVisible(); };
const notes = (id: string) => query('SELECT g.note_after FROM kiot_sale_ghi_chu g JOIN kiot_sale s ON s.id = g.sale_id WHERE s.doc_ref = $1 ORDER BY g.id', [id]).then((x) => x.map((r) => r.note_after));

test.beforeAll(async ({ request }) => {
  await query("UPDATE kiot_quay SET chi_nhanh = 'CNDVI' WHERE tenant_id = 9001 AND code = 'DVIEC'");
  await query(`INSERT INTO kiot_qr_config (tenant_id, chi_nhanh, submitter_name, submitter_role, contact_phone, bank_bin, account_number, account_holder, submitted_by, status, reviewed_by, reviewed_at)
    VALUES (9001, 'CNDVI', 'Lan', 'QL', '0900000000', '970415', '10900001', 'CUA HANG MAU', 'e2e', 'approved', 'e2e', now()) ON CONFLICT DO NOTHING`);
  const post = await client(request), khan = await itemId(HANG.khan.sku), sua = await itemId(HANG.sua.sku);
  plain = await post('/api/v1/kiot/ban-hang', { quay: 'DVIEC', lines: [{ line_key: 'a', item_id: khan, unit: 'Gói', qty: '1' }], payments: [{ method: 'TM', amount: '35000' }] }) as unknown as typeof plain;
  owed = await post('/api/v1/kiot/ban-hang', { quay: 'DVIEC', lines: [{ line_key: 'a', item_id: sua, unit: 'Lon', qty: '1' }], payments: [{ method: 'TM', amount: '130000' }], debt: '300000', partner_code: KHACH.code }) as unknown as typeof owed;
});

test('sửa ghi chú sau khi bán; mất trả lời thì chỉ gửi lại đúng ghi chú đó, ghi một lần', async ({ page }) => {
  await go(page, plain.sale_no);
  await dialog(page).getByRole('button', { name: 'Thêm ghi chú' }).click();
  await expect(dialog(page).getByRole('button', { name: 'Lưu ghi chú' })).toBeDisabled();
  await dialog(page).getByLabel('Ghi chú').fill('Khách hẹn lấy chiều');
  // máy chủ đã ghi rồi mới mất trả lời
  await page.route(/\/ghi-chu/, async (r) => { await r.fetch(); await r.abort(); }, { times: 1 });
  await dialog(page).getByRole('button', { name: 'Lưu ghi chú' }).click();
  await dialog(page).getByRole('button', { name: 'Gửi lại' }).click();
  await expect(dialog(page).locator('.ks-order-note')).toContainText('Khách hẹn lấy chiều');
  expect(await notes(plain.sale_id)).toEqual(['Khách hẹn lấy chiều']);
  await dialog(page).getByRole('button', { name: 'Sửa ghi chú' }).click();
  await dialog(page).getByLabel('Ghi chú').fill('');
  await dialog(page).getByRole('button', { name: 'Lưu ghi chú' }).click();
  await expect(dialog(page).getByRole('button', { name: 'Thêm ghi chú' })).toBeVisible();
  expect(await notes(plain.sale_id)).toEqual(['Khách hẹn lấy chiều', '']);
});

test('in lại bill thì đơn có dấu đã in; lọc được đơn chưa in', async ({ page }) => {
  await page.addInitScript(() => { window.print = () => undefined; });
  await go(page, plain.sale_no);
  await dialog(page).getByRole('button', { name: 'In lại bill' }).click();
  await expect(row(page, plain.sale_no).locator('td[data-l="In bill"]')).toHaveText('Đã in 1 lần');
  await expect(dialog(page).getByTestId('order-detail')).toBeVisible(); // hộp đang mở để yên
  await dialog(page).getByRole('button', { name: 'Đóng', exact: true }).last().click();
  const pick = page.locator('.ks-filters').getByLabel('In bill');
  await pick.selectOption({ label: 'Chưa in' });
  await expect(row(page, plain.sale_no)).toHaveCount(0);
  await expect(row(page, owed.sale_no)).toBeVisible();
  await pick.selectOption({ label: 'Đã in' });
  await expect(row(page, plain.sale_no)).toBeVisible();
  await expect(row(page, owed.sale_no)).toHaveCount(0);
});

test('mã QR phần còn nợ: đúng số tiền và nội dung có mã đơn, chưa ghi khoản thu; từ đó sang thu nợ', async ({ page }) => {
  await go(page, owed.sale_no);
  await dialog(page).getByRole('button', { name: 'QR phần còn nợ' }).click();
  await expect(page.getByTestId('debt-qr-amount')).toHaveText('300.000');
  await expect(page.getByTestId('qr-account')).toHaveText('10900001');
  await expect(page.getByTestId('debt-qr')).toContainText(owed.sale_no.replace(/[^A-Za-z0-9]/g, ''));
  expect((await query('SELECT count(*)::int AS n FROM kiot_debt_allocation c JOIN kiot_sale s ON s.id = c.sale_id WHERE s.doc_ref = $1', [owed.sale_id]))[0]!.n).toBe(0);
  await dialog(page).getByRole('button', { name: 'Thu nợ đơn này' }).click();
  await expect(page.getByText(`Thu nợ đơn ${owed.sale_no}`)).toBeVisible();
  // đơn không còn nợ thì không có nút
  await page.goto(`/#/don-hang/${encodeURIComponent(plain.sale_id)}`);
  await expect(dialog(page).getByTestId('order-detail')).toBeVisible();
  await expect(dialog(page).getByRole('button', { name: 'QR phần còn nợ' })).toHaveCount(0);
});
