// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 07:26 PM Johnny Chu - Chu Hoàng Anh] L2-BAO-ZALO — E2E chủ cửa hàng chọn nhóm Zalo nhận báo đơn; bán, gửi thuế xong thì vòng nền báo và Thiết lập ghi tin gần nhất. Zalo và nhà cung cấp hoá đơn đều GIẢ LẬP.
import { expect, test, type Page } from '@playwright/test';
import { query } from './csdl';
import { HANG, confirm, dialog, open, scan } from './mau';

const CHU = 'chu-bao-zalo@vi-du.test';
const noi = (issuer: string) => query(`UPDATE tenants SET settings = jsonb_set(settings, '{kiot,einvoice_issuer}', to_jsonb($1::text)) WHERE code = 'e2e'`, [issuer]);
const dong = (p: Page) => p.getByRole('row').filter({ hasText: 'CNZL' });
const vao = async (p: Page) => { await p.goto('/#/thiet-lap/bao-zalo'); await expect(dong(p)).toBeVisible(); };
const chon = async (p: Page, ma: string) => { await dong(p).getByRole('button').click(); await dialog(p).getByLabel('Mã nhóm Zalo').fill(ma); };
const luu = (p: Page) => dialog(p).getByRole('button', { name: 'Lưu', exact: true });
test.beforeAll(async () => {
  await query("INSERT INTO users (tenant_id, email, full_name, password_hash, role, password_set_at) SELECT tenant_id, $1, 'Chủ', password_hash, 'owner', now() FROM users WHERE email = 'quan-ly@vi-du.test' ON CONFLICT DO NOTHING", [CHU]);
  await query("UPDATE kiot_quay SET chi_nhanh = 'CNZL' WHERE code = 'BAOZALO'");
});
test.afterAll(() => noi('none'));

test('chọn nhóm nhận tin, bán và gửi thuế thì đơn được báo vào nhóm; xoá mã nhóm là tắt', async ({ page }) => {
  await noi('kiot');
  await open(page, 'BAOZALO', CHU);
  await vao(page);
  await expect(page.getByText('Đang chạy thử: không có tin nào tới Zalo thật.')).toBeVisible();
  await expect(dong(page)).toContainText('Không báo');
  await chon(page, 'nhóm có dấu');
  await expect(luu(page)).toBeDisabled();
  await dialog(page).getByLabel('Mã nhóm Zalo').fill('NHOM-KE-TOAN');
  await luu(page).click();
  await expect(dong(page)).toContainText('NHOM-KE-TOAN');

  await page.goto('/#/ban-hang');
  await scan(page, HANG.ao.barcode);
  await page.keyboard.press('F7'); await expect(confirm(page)).toBeEnabled(); await page.keyboard.press('Enter');
  await dialog(page).getByRole('button', { name: 'Gửi thuế & in bill', exact: true }).click();
  const tin = () => query("SELECT m.state, m.noi_dung ~ 'đã gửi cơ quan thuế$' AS xong FROM kiot_zalo_tin m JOIN kiot_einvoice e ON e.id = m.einvoice_id JOIN kiot_sale s ON s.id = e.sale_id JOIN kiot_quay q ON q.id = s.quay_id WHERE q.code = 'BAOZALO'");
  await expect.poll(tin, { timeout: 30_000 }).toEqual([{ state: 'sent', xong: true }]);
  await vao(page);
  await expect(dong(page)).toContainText('Đã gửi');

  await chon(page, '');
  await luu(page).click();
  await expect(dong(page)).toContainText('Không báo');
});
