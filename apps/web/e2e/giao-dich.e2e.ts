// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 10:14 PM Johnny Chu - Chu Hoàng Anh] L2-QR-GD — E2E mã VietQR của đơn và màn Giao dịch thanh toán trên API + PostgreSQL thật. Ngân hàng là cổng giả lập đọc tệp, không gọi máy thật.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { paymentsOf, query } from './csdl';
import { HANG, NGAN_HANG_GIA, open, receipt, scan } from './mau';

const nganHang = (rows: object[]) => writeFileSync(NGAN_HANG_GIA, JSON.stringify(rows.map((r, i) => ({ id: String(i), number: `FT${i}`, time: '27-12-2026 10:00:00', amount: '1000', description: '', status: '00', direction: '', customer: '', account: '', virtual_account: '', branch: '', terminal: '', method: 'QR', ...r }))));
test.beforeAll(async () => {
  mkdirSync('output', { recursive: true });
  nganHang([]);
  await query("UPDATE kiot_quay SET chi_nhanh = CASE code WHEN 'GDTIEN' THEN 'CNGD' ELSE 'CNGX' END WHERE tenant_id = 9001 AND code IN ('GDTIEN', 'GDXEM')");
  for (const cn of ['CNGD', 'CNGX']) await query(`INSERT INTO kiot_qr_config (tenant_id, chi_nhanh, submitter_name, submitter_role, contact_phone, bank_bin, account_number, account_holder, submitted_by, status, reviewed_by, reviewed_at)
    VALUES (9001, $1, 'A', 'B', '0900000001', '970415', '1020304050', 'CUA HANG THU', 'e2e', 'approved', 'e2e', now()) ON CONFLICT DO NOTHING`, [cn]);
});

test('đơn chờ chuyển khoản hiện mã VietQR đúng tiền; ngân hàng báo sai tiền thì nhắc, đúng tiền thì đơn tự chốt', async ({ page }) => {
  await open(page, 'GDTIEN');
  await scan(page, HANG.sua.barcode);
  await expect(page.getByTestId('total')).toContainText('430.000');
  await page.getByLabel('Hình thức TT').selectOption('QR');
  await page.getByRole('button', { name: /^Thanh toán/ }).click();
  await expect(page.getByTestId('qr')).toBeVisible();
  const [s] = await query("SELECT s.sale_no FROM kiot_sale s JOIN kiot_quay q ON q.id = s.quay_id WHERE q.code = 'GDTIEN'"), no = String(s!.sale_no);
  const anh = page.getByRole('img', { name: `Mã QR chuyển khoản đơn ${no}` });
  await expect(anh).toBeVisible();
  expect(await anh.getAttribute('data-payload')).toContain('5406430000');
  await expect(page.getByTestId('qr-account')).toHaveText('1020304050');
  await expect(page.getByTestId('qr-content')).toContainText(no.replace(/[^A-Z0-9]/gi, ''));
  nganHang([{ amount: '400000', description: `TT QR ${no} CNGD` }]);
  await expect(page.getByTestId('qr-mismatch')).toContainText('Khách chuyển 400.000đ, đơn cần 430.000đ');
  expect(await paymentsOf('GDTIEN')).toEqual([]);
  nganHang([{ amount: '400000', description: `TT QR ${no} CNGD` }, { amount: '430000', number: 'FTDUNG', description: `MB ${no}.CT` }]);
  await expect(receipt(page)).toContainText('430.000', { timeout: 20_000 });
  expect(await paymentsOf('GDTIEN')).toMatchObject([{ method: 'QR', amount: '430000.00' }]);
  expect(await query("SELECT s.sale_status AS st, s.qr_source AS src FROM kiot_sale s JOIN kiot_quay q ON q.id = s.quay_id WHERE q.code = 'GDTIEN'")).toEqual([{ st: 'confirmed', src: 'bank' }]);
});

test('giao dịch thanh toán: lọc ngày, phân trang, trạng thái, tổng trang, chi tiết, Excel', async ({ page }) => {
  await open(page, 'GDXEM');
  nganHang([{ amount: '1500000', customer: 'NGUOI THU', description: 'dòng đầu <b>' }, { amount: '20000', status: '05' }, ...Array.from({ length: 21 }, () => ({}))]);
  await page.goto('/#/giao-dich');
  await expect(page.getByTestId('bt-count')).toHaveText('Tổng: 23 giao dịch. Trang 1 / 1');
  await expect(page.getByRole('navigation', { name: 'Phân trang' })).toHaveCount(0);
  await expect(page.getByTestId('bt-total')).toHaveText('1.541.000');
  const dau = page.locator('tbody tr').first();
  await expect(dau).toContainText('1.500.000'); await expect(dau).toContainText('dòng đầu <b>'); await expect(dau).toContainText('Thành công');
  await expect(page.getByTitle('Mã lỗi: 05')).toHaveText('05');
  await expect(dau.getByRole('link', { name: 'Chi tiết' })).toHaveAttribute('href', 'https://vi-du.test/gd/0');
  const [tep] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Xuất Excel' }).click()]);
  const xls = readFileSync((await tep.path())!, 'utf8');
  expect([xls.includes('Nội dung giao dịch'), xls.includes('dòng đầu &#60;b&#62;'), xls.includes('Tổng trang này'), (xls.match(/<tr>/g) ?? []).length]).toEqual([true, true, true, 25]);
  await page.getByLabel('Số dòng / trang').selectOption('10');
  await expect(page.getByTestId('bt-count')).toHaveText('Tổng: 23 giao dịch. Trang 1 / 3');
  await page.getByRole('button', { name: 'Trang cuối' }).click();
  await expect(page.locator('tbody tr')).toHaveCount(3);
  await expect(page.locator('tbody tr').first()).toContainText('21');
  await expect(page.getByRole('button', { name: 'Trang sau' })).toBeDisabled();
  nganHang([]);
  await page.getByRole('button', { name: 'Tìm kiếm' }).click();
  await expect(page.getByText('Không có giao dịch nào trong khoảng này')).toBeVisible();
  await page.getByLabel('Đến ngày').fill('2020-01-01');
  await expect(page.getByRole('alert')).toContainText('"Từ ngày" phải nhỏ hơn hoặc bằng "Đến ngày"');
  await expect(page.getByRole('button', { name: 'Tìm kiếm' })).toBeDisabled();
});
