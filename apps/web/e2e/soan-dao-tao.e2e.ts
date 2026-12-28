// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 02:58 AM Johnny Chu - Chu Hoàng Anh] L4-SOAN-DAO-TAO — E2E soạn bài đào tạo: thêm, ẩn, hiện, hai người cùng sửa, mất trả lời, thu ngân không soạn được.
import { expect, test } from '@playwright/test';
import { query } from './csdl';
import { open } from './mau';

const CHU = 'chu-dao-tao@vi-du.test';
const don = () => query("DELETE FROM kiot_dao_tao WHERE tenant_id = 9001 AND code LIKE 'SD%'");
test.beforeAll(async () => {
  await query(`INSERT INTO users (tenant_id, email, full_name, password_hash, role, password_set_at) SELECT tenant_id, $1, 'Chủ', password_hash, 'owner', now() FROM users WHERE email = 'quan-ly@vi-du.test' ON CONFLICT DO NOTHING`, [CHU]);
  await don();
});
test.afterAll(don);

test('chủ soạn bài mới: thiếu thì chỉ đúng chỗ; lưu xong thu ngân xem được, ẩn thì thôi; người khác vừa sửa thì không ghi đè; mất trả lời bấm gửi lại vẫn một bài', async ({ page, browser }) => {
  await open(page, 'TRONG', CHU);
  await page.getByRole('link', { name: 'Đào tạo' }).click();
  await page.getByRole('link', { name: 'Soạn bài' }).click();
  await page.getByRole('button', { name: 'Thêm bài', exact: true }).click();
  const form = page.getByRole('form'), luu = form.getByRole('button', { name: 'Lưu bài' });
  await form.getByLabel('Mã bài').fill('SD1');
  await form.getByLabel('Tên bài', { exact: true }).fill('Đóng gói quà');
  await form.getByLabel('Tên chủ đề').fill('Chuẩn bị');
  await form.getByLabel('Tên bài học').fill('Chọn giấy');
  await form.getByLabel('Liên kết YouTube').fill('https://vi-du.test/video');
  await luu.click();
  await expect(form.getByRole('alert')).toHaveText('Bài học 1.1: không nhận ra video YouTube trong liên kết.');
  await form.getByLabel('Liên kết YouTube').fill('');
  await form.getByLabel('Nội dung').fill('Giấy đỏ cho dịp Tết');
  await form.getByRole('button', { name: 'Thêm câu hỏi' }).click();
  await form.getByLabel('Câu hỏi', { exact: true }).fill('Hết giấy đỏ?');
  await form.getByLabel('Trả lời').fill('Dùng giấy vàng.');
  await form.getByRole('button', { name: 'Thêm tài liệu' }).click();
  await form.getByLabel('Tên tài liệu').fill('Mẫu gói');
  await form.getByLabel('Địa chỉ').fill('https://vi-du.test/mau.pdf');
  await luu.click();
  await expect(form.getByRole('status')).toHaveText('Đã lưu bài Đóng gói quà.');
  await expect(form.getByLabel('Mã bài')).not.toBeEditable();

  const tn = await (await browser.newContext()).newPage();
  await open(tn, 'TRONG');
  await tn.goto('/#/dao-tao/SD1');
  const bai = tn.getByRole('region', { name: 'Đóng gói quà' });
  await expect(bai).toContainText('Giấy đỏ cho dịp Tết');
  await expect(bai.getByRole('link', { name: 'Mẫu gói' })).toHaveAttribute('href', 'https://vi-du.test/mau.pdf');
  await expect(tn.getByRole('link', { name: 'Soạn bài' })).toHaveCount(0);
  await tn.goto('/#/dao-tao?soan=1');
  await expect(tn.getByText('Bạn không có quyền soạn bài đào tạo')).toBeVisible();

  await form.getByLabel('Hiện cho nhân viên').uncheck();
  await page.getByRole('button', { name: 'Thêm bài', exact: true }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Huỷ' }).click();
  await luu.click();
  await expect(page.getByRole('button', { name: 'Đóng gói quà (đang ẩn)' })).toBeVisible();
  await tn.goto('/#/dao-tao/SD1');
  await tn.reload();
  await expect(tn.getByRole('navigation', { name: 'Bài đào tạo' }).or(tn.getByText('Chưa có bài học.'))).toBeVisible();
  await expect(bai).toHaveCount(0);

  await query("UPDATE kiot_dao_tao SET title = 'Người khác đổi', updated_at = now() + interval '1 second' WHERE tenant_id = 9001 AND code = 'SD1'");
  await form.getByLabel('Tên bài', { exact: true }).fill('Tôi đổi');
  await luu.click();
  await expect(form.getByRole('alert')).toContainText('vừa được người khác sửa');
  await form.getByRole('button', { name: /^Tải lại bài này/ }).click();
  await expect(form.getByLabel('Tên bài', { exact: true })).toHaveValue('Người khác đổi');

  let lan = 0;
  await page.route('**/api/v1/kiot/dao-tao', async (r) => { if (r.request().method() !== 'PUT' || lan++ > 0) return r.continue(); await r.fetch(); await r.abort('connectionreset'); });
  await form.getByLabel('Tên bài', { exact: true }).fill('Đóng gói quà Tết');
  await luu.click();
  await form.getByRole('button', { name: 'Gửi lại' }).click();
  await expect(form.getByRole('status')).toHaveText('Đã lưu bài Đóng gói quà Tết.');
  expect(await query("SELECT code, title, active FROM kiot_dao_tao WHERE tenant_id = 9001 AND code LIKE 'SD%'")).toEqual([{ code: 'SD1', title: 'Đóng gói quà Tết', active: false }]);
  await tn.context().close();
});
