// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 02:10 AM Johnny Chu - Chu Hoàng Anh] L3-DANH-MUC-BAN — E2E mục Nhóm hàng ở màn bán: chủ chọn nhóm cho chi nhánh, lưu xong thấy tên nhóm; bỏ chọn hết thì về mọi nhóm.
import { expect, test } from '@playwright/test';
import { query } from './csdl';
import { dialog, HANG, open } from './mau';

const CHU = 'chu-nhom-hang@vi-du.test';
test.beforeAll(async () => {
  await query(`INSERT INTO users (tenant_id, email, full_name, password_hash, role, password_set_at) SELECT tenant_id, $1, 'Chủ', password_hash, 'owner', now() FROM users WHERE email = 'quan-ly@vi-du.test' ON CONFLICT DO NOTHING`, [CHU]);
  await query("WITH g AS (INSERT INTO cc_categories (tenant_id, kind, code, name, created_by) VALUES (9001, 'group', 'NHOMMB', 'Nhóm màn bán', 'e2e') RETURNING id) UPDATE cc_items SET category_id = (SELECT id FROM g) WHERE tenant_id = 9001 AND name = $1 AND category_id IS NULL", [HANG.ao.name]);
});
test.afterAll(async () => {
  await query("DELETE FROM kiot_nhom_hien WHERE chi_nhanh = 'CNQ'");
  await query("UPDATE cc_items SET category_id = NULL WHERE category_id = (SELECT id FROM cc_categories WHERE tenant_id = 9001 AND code = 'NHOMMB')");
});

test('nhóm hàng ở màn bán: chọn cho một chi nhánh, chi nhánh khác không đổi; bỏ chọn thì về mọi nhóm', async ({ page }) => {
  await open(page, 'QUYA', CHU);
  await page.goto('/#/thiet-lap/nhom-hang');
  const line = page.getByRole('row').filter({ has: page.getByRole('cell', { name: 'CNQ', exact: true }) }), box = dialog(page), save = box.getByRole('button', { name: 'Lưu' });
  await expect(line).toContainText('Mọi nhóm');
  await line.getByRole('button', { name: 'Đổi' }).click();
  await box.getByRole('checkbox', { name: 'Nhóm màn bán' }).check();
  await page.screenshot({ path: 'output/e2e/thiet-lap-nhom-hang.png' });
  await save.click();
  await expect(line).toContainText('Nhóm màn bán');
  expect(await query('SELECT chi_nhanh, nhom FROM kiot_nhom_hien')).toEqual([{ chi_nhanh: 'CNQ', nhom: ['NHOMMB'] }]);
  await page.reload();
  await line.getByRole('button', { name: 'Đổi' }).click();
  await box.getByRole('checkbox', { name: 'Nhóm màn bán' }).uncheck();
  await save.click();
  await expect(line).toContainText('Mọi nhóm');
});
