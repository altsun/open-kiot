// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 07:34 PM Johnny Chu - Chu Hoàng Anh] P5-TC — E2E thông tin cửa hàng: chủ lưu ở Thiết lập, bill in ở quầy có ngay tên, địa chỉ của chi nhánh và logo; logo hỏng vẫn in được.
import { expect, test } from '@playwright/test';
import { query } from './csdl';
import { confirm, dialog, HANG, open, receipt, scan, spyPrint } from './mau';

const CHU = 'chu-cua-hang@vi-du.test', LOGO = 'https://anh.mau.test/logo.png';
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
const xoa = () => query(`DELETE FROM kiot_thong_tin_in WHERE tenant_id = (SELECT id FROM tenants WHERE code = 'e2e')`);
test.beforeAll(async () => {
  await xoa();
  await query(`INSERT INTO users (tenant_id, email, full_name, password_hash, role, password_set_at) SELECT tenant_id, $1, 'Chủ', password_hash, 'owner', now() FROM users WHERE email = 'quan-ly@vi-du.test' ON CONFLICT DO NOTHING`, [CHU]);
});
test.afterAll(xoa);

test('lưu thông tin chung và riêng chi nhánh: bill xem trước và bill in có đủ; chờ logo tải xong mới in', async ({ page }) => {
  const printed = await spyPrint(page);
  let send = () => {};
  const held = new Promise<void>((r) => { send = r; });
  let asked = 0;
  await page.route(LOGO, async (r) => { asked++; await held; await r.fulfill({ contentType: 'image/png', body: PNG }); });
  await open(page, 'QUYA', CHU);
  await page.goto('/#/thiet-lap/cua-hang');
  const o = (name: string) => page.getByLabel(name, { exact: true }), save = page.getByRole('button', { name: 'Lưu', exact: true });
  await expect(save).toBeDisabled(); // chưa đổi gì
  await o('Tên cửa hàng').fill('Sữa Mẫu');
  await o('Số điện thoại').fill('19001234');
  await o('Giờ mở cửa').fill('7h - 21h30');
  await o('Địa chỉ ảnh logo').fill('http://anh.mau.test/logo.png');
  await expect(page.getByRole('alert')).toContainText('phải bắt đầu bằng https://');
  await expect(save).toBeDisabled();
  await o('Địa chỉ ảnh logo').fill(LOGO);
  await expect(page.getByRole('group', { name: 'Đầu phiếu' })).toContainText('Giờ mở cửa: 7h - 21h30');
  await save.click();
  await expect(page.getByText('Đã lưu.')).toBeVisible();
  await page.getByLabel('Áp dụng cho').selectOption('CNQ');
  await expect(o('Tên cửa hàng')).toHaveAttribute('placeholder', 'Sữa Mẫu');
  await o('Địa chỉ').fill('2 phố Mẫu');
  await save.click();
  await expect(page.getByText('Đã lưu.')).toBeVisible();

  await page.goto('/#/ban-hang');
  await scan(page, HANG.ao.barcode);
  await page.keyboard.press('F7');
  await confirm(page).click();
  await expect(receipt(page)).toBeVisible();
  for (const s of ['Sữa Mẫu', '19001234', '2 phố Mẫu', 'Hotline: 19001234']) await expect(page.getByTestId('bill-preview').first()).toContainText(s);
  await page.keyboard.press('p');
  await expect.poll(() => asked).toBeGreaterThan(0);
  expect(printed).toHaveLength(0); // logo chưa về
  send();
  await expect.poll(() => printed.length).toBe(1);
  for (const s of ['2 phố Mẫu', 'Giờ mở cửa: 7h - 21h30']) expect(printed[0]!.text).toContain(s);
  await page.keyboard.press('Enter');
  await expect(dialog(page)).toHaveCount(0);
});

test('logo không tải được thì bill vẫn in, không có ảnh; người chỉ xem không sửa được', async ({ page }) => {
  const printed = await spyPrint(page);
  await page.route(LOGO, (r) => r.abort());
  await open(page, 'QUYA', 'quan-ly@vi-du.test');
  await page.goto('/#/thiet-lap/cua-hang');
  await expect(page.getByLabel('Tên cửa hàng', { exact: true })).toHaveAttribute('readonly', '');
  await expect(page.getByRole('button', { name: 'Lưu', exact: true })).toHaveCount(0);
  await page.goto('/#/ban-hang');
  await scan(page, HANG.ao.barcode);
  await page.keyboard.press('F7');
  await confirm(page).click();
  await expect(receipt(page)).toBeVisible();
  await page.keyboard.press('p');
  await expect.poll(() => printed.length).toBe(1);
  expect(printed[0]!.text.toUpperCase()).toContain('SỮA MẪU'); // bill in tên cửa hàng chữ hoa
});

test('bill có logo mà máy in lỗi sau khi logo về: vẫn báo đúng số đơn, bấm In lại thì in và hết báo', async ({ page }) => {
  const printed = await spyPrint(page);
  await page.addInitScript(() => {
    const that = window.print;
    window.print = function print(this: Window) { const t = window.top as unknown as { hongIn?: number }; if (t.hongIn) { t.hongIn--; throw new Error('may in'); } that.call(this ?? window); };
  });
  let send = () => {};
  const held = new Promise<void>((r) => { send = r; });
  await page.route(LOGO, async (r) => { await held; await r.fulfill({ contentType: 'image/png', body: PNG }); });
  await open(page, 'QUYA');
  await page.evaluate(() => { (window as unknown as { hongIn: number }).hongIn = 1; });
  await scan(page, HANG.ao.barcode);
  await page.keyboard.press('F7');
  await confirm(page).click();
  await expect(receipt(page)).toBeVisible();
  await page.keyboard.press('p');
  await expect(page.locator('iframe[data-bill]')).toHaveCount(1); // đang chờ logo
  await page.keyboard.press('Enter');
  await expect(receipt(page)).toHaveCount(0);
  send();
  const loi = page.getByRole('alert').filter({ hasText: 'Chưa in được bill của đơn' });
  await expect(loi).toBeVisible();
  await expect(page.locator('iframe[data-bill]')).toHaveCount(0);
  expect(printed).toHaveLength(0);
  await loi.getByRole('button', { name: 'In lại bill' }).click();
  await expect.poll(() => printed.length).toBe(1);
  await expect(loi).toHaveCount(0);
});
