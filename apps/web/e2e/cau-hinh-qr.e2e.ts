// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 07:29 PM Johnny Chu - Chu Hoàng Anh] L2-QR-CH — E2E cấu hình QR trên API + PostgreSQL thật: cửa hàng gửi, quản trị yêu cầu gửi lại, cửa hàng bổ sung, quản trị đồng ý, xuất Excel.
import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { query } from './csdl';
import { dialog, open, signIn } from './mau';
import { muc } from './menu';

const CHU = 'chu-qr@vi-du.test';
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
const tep = (name: string, buffer = PNG) => ({ name, mimeType: 'image/png', buffer });
const chon = (p: Page, anh: string, f: ReturnType<typeof tep>) => p.getByRole('region', { name: anh }).locator('input[type=file]').setInputFiles(f);
const gui = (p: Page, name: string) => p.getByRole('button', { name, exact: true }).click();
const dong = () => query("SELECT status, submit_count, submitter_name, shop_note, admin_note, bank_bin, account_number, qr_image_id IS NOT NULL AS qr, bill_image_id IS NOT NULL AS bill FROM kiot_qr_config WHERE tenant_id = 9001 AND chi_nhanh = 'CNCHQR'");

test.beforeAll(async () => {
  await query(`INSERT INTO users (tenant_id, email, full_name, password_hash, role, password_set_at) SELECT tenant_id, $1, 'Chủ QR', password_hash, 'owner', now() FROM users WHERE tenant_id = 9001 AND email = 'quan-ly@vi-du.test' ON CONFLICT DO NOTHING`, [CHU]);
  await query("UPDATE kiot_quay SET chi_nhanh = 'CNCHQR' WHERE tenant_id = 9001 AND code = 'CHQR'");
});

test('cửa hàng gửi cấu hình QR, quản trị yêu cầu gửi lại rồi đồng ý; cửa hàng thấy phản hồi', async ({ page }) => {
  await open(page, 'CHQR');
  await page.goto('/#/cau-hinh-qr');
  await expect(page.getByTestId('qc-state')).toContainText('ảnh mã QR');
  await expect(page.getByRole('link', { name: 'QR các cửa hàng' })).toHaveCount(0);
  await gui(page, 'Gửi thông tin');
  await expect(page.getByRole('alert')).toContainText('Còn thiếu: ảnh mã QR, ảnh phiếu bán hàng, họ tên người điền');
  await chon(page, 'Ảnh mã QR', tep('qr.png', Buffer.from('%PDF-1.7')));
  await expect(page.getByRole('alert')).toContainText('Ảnh mã QR ("qr.png"): chỉ nhận ảnh JPG');
  await chon(page, 'Ảnh mã QR', tep('qr.png'));
  await chon(page, 'Ảnh phiếu bán hàng', tep('bill.png'));
  await expect(page.getByRole('img', { name: 'Ảnh mã QR' })).toBeVisible();
  await page.getByLabel('Họ và tên').fill('Lan Thử');
  await page.getByLabel('Số điện thoại / Zalo').fill('0900000001');
  await page.getByLabel('Chức vụ tại cửa hàng').fill('Thu ngân');
  await page.getByRole('combobox', { name: /^Ngân hàng/ }).selectOption('970415');
  await page.getByLabel('Số tài khoản').fill('0012 3456 7890');
  await page.getByLabel('Ghi chú', { exact: true }).fill('dòng 1\ndòng 2 <b>đậm</b>');
  await gui(page, 'Gửi thông tin');
  await expect(page.getByRole('alert')).toContainText('tích vào ô cam kết');
  expect(await dong()).toEqual([]);
  await page.getByRole('checkbox').check();
  await gui(page, 'Gửi thông tin');
  await expect(page.getByTestId('qc-state')).toContainText('đang chờ duyệt');
  await expect(page.getByTestId('qc-state')).toContainText('Chưa có tài khoản nhận tiền được duyệt');
  expect(await dong()).toEqual([{ status: 'pending', submit_count: 1, submitter_name: 'Lan Thử', shop_note: 'dòng 1\ndòng 2 <b>đậm</b>', admin_note: '', bank_bin: '970415', account_number: '001234567890', qr: true, bill: true }]);
  await page.reload();
  await expect(page.getByRole('img', { name: 'Ảnh phiếu bán hàng' })).toBeVisible();

  await page.context().clearCookies();
  await page.goto('about:blank');
  await signIn(page, CHU);
  await expect(muc(page, 'Đơn hàng')).toHaveCount(1);
  await page.getByRole('combobox', { name: 'Quầy' }).selectOption('CHQR');
  await page.goto('/#/cau-hinh-qr/tong-hop');
  const hang = page.locator('tr[data-branch="CNCHQR"]');
  await expect(hang).toContainText('Chờ duyệt');
  await expect(page.getByTestId('qc-n-full')).toContainText('1');
  await page.getByTestId('qc-n-missing').click();
  await expect(hang).toHaveCount(0);
  await page.getByTestId('qc-n-all').click();
  await page.getByLabel('Tìm cửa hàng').fill('001234567890');
  await expect(page.getByTestId('qc-count')).toHaveText('1 cửa hàng');
  await hang.getByRole('button', { name: 'Xem ảnh QR' }).click();
  await expect(dialog(page).getByRole('img')).toBeVisible();
  await page.keyboard.press('Escape');
  await hang.getByTitle('Bấm để đọc trọn ghi chú').click();
  await expect(dialog(page)).toContainText('dòng 2 <b>đậm</b>');
  await page.keyboard.press('Escape');
  await hang.getByRole('button', { name: 'Yêu cầu gửi lại' }).click();
  await expect(hang.getByRole('alert')).toContainText('Ghi lý do');
  await hang.getByRole('textbox').fill('Ảnh phiếu mờ');
  await hang.getByRole('button', { name: 'Yêu cầu gửi lại' }).click();
  await expect(hang.locator('.bz-badge').first()).toHaveText('Yêu cầu gửi lại');
  const [tai] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Xuất Excel' }).click()]);
  const excel = readFileSync((await tai.path())!, 'utf8');
  expect([tai.suggestedFilename().endsWith('.xls'), excel.includes('ss:Name="CÒN THIẾU"'), excel.includes('>001234567890<'), excel.includes('YÊU CẦU GỬI LẠI')]).toEqual([true, true, true, true]);

  await page.goto('/#/cau-hinh-qr');
  await page.getByRole('combobox', { name: 'Quầy', exact: true }).selectOption('CHQR');
  await expect(page.getByTestId('qc-state')).toContainText('Phản hồi của quản trị: Ảnh phiếu mờ');
  await chon(page, 'Ảnh phiếu bán hàng', tep('bill2.png'));
  await page.getByRole('checkbox').check();
  await gui(page, 'Gửi lại');
  await expect(page.getByTestId('qc-state')).toContainText('đang chờ duyệt');
  await page.getByRole('link', { name: 'QR các cửa hàng' }).click();
  // [2026-12-28 03:03 AM Johnny Chu - Chu Hoàng Anh] DP — ca khác cũng khai chi nhánh đã duyệt QR trong cùng CSDL: so với số trước khi bấm, không so số tuyệt đối
  await expect(hang).toBeVisible();
  const daDuyet = Number.parseInt(await page.getByTestId('qc-n-approved').innerText(), 10);
  await hang.getByRole('button', { name: 'Đồng ý' }).click();
  await expect(page.getByTestId('qc-n-approved')).toHaveText(new RegExp(`^${daDuyet + 1}\\D`));
  expect(await dong()).toMatchObject([{ status: 'approved', submit_count: 2, qr: true, bill: true }]);
});

test('thu ngân mở thẳng địa chỉ bảng tổng hợp thì không xem được', async ({ page }) => {
  await open(page, 'CHQR');
  await page.goto('/#/cau-hinh-qr/tong-hop');
  await expect(page.getByText('Tài khoản này không xem được bảng tổng hợp')).toBeVisible();
});
