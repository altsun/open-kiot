// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 06:40 PM Johnny Chu - Chu Hoàng Anh] L2-VOUCHER-GIAY-MAN — E2E mục Voucher giấy ở Thiết lập: khai loại rồi thu được ở hộp chia tiền, sửa, ngừng nhận; mất trả lời bấm lại vẫn một loại; thu ngân chỉ xem hoặc không vào. API + PostgreSQL thật.
import { expect, test, type Page } from '@playwright/test';
import { query } from './csdl';
import { dialog, HANG, open, receipt, scan } from './mau';

const CHU = 'chu-vcgiay@vi-du.test', TEN = 'Voucher khai trương';
const loai = () => query("SELECT ma, ten, menh_gia::text, hinh_thuc_kt, chi_nhanh, dang_dung FROM kiot_voucher_giay WHERE ma LIKE 'KT30%' ORDER BY ma");
const vao = async (page: Page) => { await page.goto('/#/thiet-lap/voucher-giay'); await expect(page.getByRole('table', { name: 'Voucher giấy' })).toBeVisible(); };
const luu = (p: Page) => dialog(p).getByRole('button', { name: 'Lưu', exact: true });
test.beforeAll(async () => {
  await query("UPDATE kiot_quay SET chi_nhanh = 'CNVG' WHERE code = 'VCGMAN'"); // chi nhánh riêng: các ca khác không thấy loại này trong hộp chia tiền
  await query(`INSERT INTO users (tenant_id, email, full_name, password_hash, role, password_set_at) SELECT tenant_id, $1, 'Chủ', password_hash, 'owner', now() FROM users WHERE email = 'quan-ly@vi-du.test' ON CONFLICT DO NOTHING`, [CHU]);
});

test('khai loại ở Thiết lập rồi thu được ở hộp chia tiền; mất trả lời bấm lại vẫn một loại; ngừng nhận thì hết dòng', async ({ page }) => {
  await open(page, 'VCGMAN', CHU);
  await vao(page);
  await page.getByRole('button', { name: 'Thêm loại' }).click();
  await dialog(page).getByLabel('Mã loại').fill('kt30');
  await dialog(page).getByLabel('Tên trên bill').fill(TEN);
  await dialog(page).getByLabel('Mệnh giá một tờ').fill('0');
  await dialog(page).getByLabel(/^Chi nhánh nhận/).fill('cnvg');
  await luu(page).click();
  await expect(dialog(page).getByRole('alert')).toHaveText('Mệnh giá phải là số đồng nguyên lớn hơn 0.');
  await dialog(page).getByLabel('Mệnh giá một tờ').fill('30.000');
  let mat = 0;
  await page.route('**/api/v1/kiot/voucher-giay', async (r) => { if (r.request().method() === 'POST' && mat++ === 0) { await r.fetch(); await r.abort(); } else await r.continue(); });
  await luu(page).click();
  await expect(dialog(page).getByRole('alert')).toBeVisible();
  await luu(page).click();
  await expect(page.getByRole('status').filter({ hasText: `Đã lưu ${TEN}.` })).toBeVisible();
  expect(await loai()).toEqual([{ ma: 'KT30', ten: TEN, menh_gia: '30000', hinh_thuc_kt: '', chi_nhanh: 'CNVG', dang_dung: true }]);
  const dong = page.getByRole('row').filter({ hasText: 'KT30' });
  await expect(dong).toContainText('30.000');
  await expect(dong).toContainText('Đang nhận');

  await page.goto('/#/');
  await scan(page, HANG.ta.barcode); // 215.000
  await page.keyboard.press('F9');
  await dialog(page).getByRole('checkbox', { name: 'Thẻ' }).uncheck();
  await dialog(page).getByRole('checkbox', { name: TEN }).check();
  await expect(dialog(page).getByLabel(`Số tiền ${TEN}`, { exact: true })).toHaveValue('210.000');
  await dialog(page).getByRole('checkbox', { name: 'Thẻ' }).check();
  await dialog(page).getByRole('button', { name: 'Xác nhận' }).click();
  await expect(receipt(page)).toContainText(`${TEN} × 7 tờ`);
  await page.keyboard.press('Enter');

  await vao(page);
  await page.getByRole('button', { name: `Ngừng nhận ${TEN}` }).click();
  await expect(page.getByRole('status').filter({ hasText: `Đã ngừng nhận ${TEN}.` })).toBeVisible();
  await page.goto('/#/');
  await scan(page, HANG.ta.barcode);
  await page.keyboard.press('F9');
  await expect(dialog(page).getByRole('checkbox', { name: 'Thẻ' })).toBeVisible();
  await expect(dialog(page).getByRole('checkbox', { name: TEN })).toHaveCount(0);
});

test('sửa loại: mã khoá, đổi mệnh giá và hình thức Kế toán; khai trùng mã thì báo, không ghi đè', async ({ page }) => {
  await query("INSERT INTO kiot_voucher_giay (tenant_id, ma, ten, menh_gia, chi_nhanh) SELECT tenant_id, 'KT30B', 'Voucher B', 10000, 'CNVG' FROM kiot_quay WHERE code = 'VCGMAN' ON CONFLICT DO NOTHING");
  await open(page, 'VCGMAN', CHU);
  await vao(page);
  await page.getByRole('button', { name: 'Sửa loại Voucher B' }).click();
  await expect(dialog(page).getByLabel('Mã loại')).toBeDisabled();
  await dialog(page).getByLabel('Mệnh giá một tờ').fill('15.000');
  await dialog(page).getByLabel(/^Mã hình thức/).fill('VC_B');
  await luu(page).click();
  await expect(page.getByRole('row').filter({ hasText: 'KT30B' })).toContainText('15.000');
  await page.getByRole('button', { name: 'Thêm loại' }).click();
  await dialog(page).getByLabel('Mã loại').fill('KT30B');
  await dialog(page).getByLabel('Tên trên bill').fill('Voucher khác');
  await dialog(page).getByLabel('Mệnh giá một tờ').fill('99.000');
  await luu(page).click();
  await expect(dialog(page).getByRole('alert')).toBeVisible();
  expect((await loai()).filter((r) => (r as { ma: string }).ma === 'KT30B')).toEqual([{ ma: 'KT30B', ten: 'Voucher B', menh_gia: '15000', hinh_thuc_kt: 'VC_B', chi_nhanh: 'CNVG', dang_dung: true }]);
});

test('quản lý chỉ xem được cấu hình thì không có nút khai, sửa', async ({ page }) => {
  await open(page, 'VCGMAN', 'quan-ly@vi-du.test');
  await vao(page);
  await expect(page.getByRole('button', { name: 'Thêm loại' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /^Sửa loại/ })).toHaveCount(0);
});
