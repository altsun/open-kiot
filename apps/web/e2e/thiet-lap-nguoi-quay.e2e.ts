// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 08:06 PM Johnny Chu - Chu Hoàng Anh] P5-NQ — E2E người dùng quầy: chủ chọn một thu ngân rồi bật giới hạn, thu ngân kia không còn thấy quầy; chủ tự khoá mình vẫn mở lại được.
import { expect, test } from '@playwright/test';
import { query } from './csdl';
import { dialog, open, search, signIn } from './mau';

const CHU = 'chu-cua-hang@vi-du.test', CHU_HANG = `(SELECT id FROM tenants WHERE code = 'e2e')`;
const moQuay = () => query(`UPDATE kiot_quay_nguoi SET archived_at = coalesce(archived_at, now()), cho_bat = false WHERE tenant_id = ${CHU_HANG}`);
test.beforeAll(async () => {
  await query(`INSERT INTO users (tenant_id, email, full_name, password_hash, role, password_set_at) SELECT tenant_id, $1, 'Chủ', password_hash, 'owner', now() FROM users WHERE email = 'quan-ly@vi-du.test' ON CONFLICT DO NOTHING`, [CHU]);
});
test.afterAll(async () => { await moQuay(); await query(`DELETE FROM users WHERE email LIKE 'nq-%@vi-du.test'`); });

test('chọn Lan rồi bật giới hạn: Minh và chủ không còn thấy quầy để bán, Lan vẫn bán; tắt thì ai cũng thấy lại', async ({ page, browser }) => {
  await open(page, 'KEB', CHU);
  await page.goto('/#/thiet-lap/nguoi-quay');
  const quay = page.getByRole('main').getByRole('combobox', { name: 'Quầy', exact: true }), cho = (ten: string) => page.getByRole('switch', { name: `Cho ${ten} dùng quầy` });
  await expect(quay).toHaveValue('KEB');
  await expect(page.getByRole('button', { name: 'Bật giới hạn' })).toBeDisabled();
  await page.getByLabel('Tìm theo tên hoặc email').fill('lan@');
  await page.keyboard.press('Enter');
  await expect(cho('Minh')).toHaveCount(0);
  await cho('Lan').click();
  await expect(cho('Lan')).toBeChecked();
  await page.getByRole('button', { name: 'Bật giới hạn' }).click();
  await expect(dialog(page)).toContainText('kể cả chủ cửa hàng cũng phải có tên');
  await dialog(page).getByRole('button', { name: /Bật giới hạn/ }).click();
  await expect(page.getByText('Chỉ 1 người trong danh sách dùng được quầy này.')).toBeVisible();
  await cho('Lan').click(); // người cuối cùng
  await expect(page.getByRole('alert')).toContainText('Đây là người cuối cùng');
  await expect(cho('Lan')).toBeChecked();
  await page.getByLabel('Tìm theo tên hoặc email').fill('');
  await page.keyboard.press('Enter');
  await cho('Minh').click(); // cấp thêm rồi thu hồi
  await expect(page.getByText('Chỉ 2 người trong danh sách dùng được quầy này.')).toBeVisible();
  await cho('Minh').click();
  await expect(page.getByText('Chỉ 1 người trong danh sách dùng được quầy này.')).toBeVisible();
  await expect(cho('Minh')).not.toBeChecked();

  const khac = await browser.newContext(), minh = await khac.newPage();
  await signIn(minh, 'minh@vi-du.test');
  const chon = minh.getByRole('combobox', { name: 'Quầy', exact: true });
  await expect(chon.locator('option[value="KEA"]')).toHaveCount(1);
  await expect(chon.locator('option[value="KEB"]')).toHaveCount(0);
  const kia = await browser.newContext(), lan = await kia.newPage();
  await open(lan, 'KEB', 'lan@vi-du.test');
  await kia.close();

  await page.goto('/#/ban-hang');
  await page.reload(); // quầy nhớ từ trước là KEB nhưng chủ không có tên
  await expect(page.getByRole('combobox', { name: 'Quầy', exact: true })).toHaveValue('');
  await expect(search(page)).toHaveCount(0);
  await page.goto('/#/thiet-lap/nguoi-quay'); // vẫn vào được khi chưa chọn quầy
  await quay.selectOption('KEB');
  await page.getByRole('button', { name: 'Tắt giới hạn' }).click();
  await dialog(page).getByRole('button', { name: /Tắt giới hạn/ }).click();
  await expect(page.getByText('Đã chọn sẵn 1 người, bật giới hạn thì mới áp dụng.')).toBeVisible();
  await minh.reload();
  await expect(chon.locator('option[value="KEB"]')).toHaveCount(1);
  await khac.close();
});

test('hơn 50 người: sang trang sau, trang cuối, về trang đầu; tìm thì về trang một; người chỉ xem không bấm được', async ({ page }) => {
  await query(`INSERT INTO users (tenant_id, email, full_name, password_hash, role) SELECT id, 'nq-' || lpad(n::text, 3, '0') || '@vi-du.test', 'Nhân viên ' || lpad(n::text, 3, '0'), 'x', 'kiot_thu_ngan' FROM tenants, generate_series(1, 110) n WHERE code = 'e2e'`);
  await open(page, 'KEB', 'quan-ly@vi-du.test'); // quản lý xem được, không sửa được
  await page.goto('/#/thiet-lap/nguoi-quay');
  const trang = page.getByRole('navigation', { name: 'Trang', exact: true }), nut = (name: string) => trang.getByRole('button', { name }), hang = page.getByRole('switch');
  await expect(trang).toContainText('Trang 1/3');
  await expect(hang).toHaveCount(50);
  await expect(hang.first()).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Bật giới hạn' })).toHaveCount(0);
  await expect(nut('Trang trước')).toBeDisabled();
  await nut('Trang sau').click();
  await expect(trang).toContainText('Trang 2/3');
  await nut('Trang cuối').click();
  await expect(trang).toContainText('Trang 3/3');
  await expect(nut('Trang sau')).toBeDisabled();
  await nut('Trang trước').click();
  await expect(trang).toContainText('Trang 2/3');
  await nut('Trang đầu').click();
  await expect(trang).toContainText('Trang 1/3');
  await nut('Trang sau').click();
  await page.getByLabel('Tìm theo tên hoặc email').fill('nhân viên 1');
  await page.getByRole('button', { name: 'Tìm', exact: true }).click();
  await expect(trang).toHaveCount(0);
  await expect(hang).toHaveCount(11); // 100 tới 110
});
