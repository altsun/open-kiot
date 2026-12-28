// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 07:05 PM Johnny Chu - Chu Hoàng Anh] L4-TON-Z — E2E: người quản lý bật tồn có hoá đơn cho chi nhánh; quầy hiện "4 (+6 Z)", bán 6 bị chặn, bán 4 được. Số của Kế toán đặt thẳng vào CSDL; đường lấy số từ Kế toán thử ở apps/api/test/ton-hoa-don.test.ts.
import { expect, test } from '@playwright/test';
import { query, salesOf } from './csdl';
import { client, confirm, HANG_RIENG, itemId, open, receipt, row, scan } from './mau';

const h = HANG_RIENG.TONZ, CHU = 'chu-ton-z@vi-du.test';
test.beforeAll(async () => {
  await query(`INSERT INTO users (tenant_id, email, full_name, password_hash, role, password_set_at) SELECT tenant_id, $1, 'Chủ', password_hash, 'owner', now() FROM users WHERE email = 'quan-ly@vi-du.test' ON CONFLICT DO NOTHING`, [CHU]);
  await query("UPDATE kiot_quay SET chi_nhanh = 'CNTONZ', kho = 'KTONZ' WHERE tenant_id = 9001 AND code = 'TONZ'");
});
test.afterAll(() => query("UPDATE kiot_ton_hoa_don_bat SET bat = false WHERE tenant_id = 9001 AND chi_nhanh = 'CNTONZ'"));

test('tồn 10 có 6 không hoá đơn: tắt thì hiện 10; bật thì hiện 4 (+6 Z), bán 6 bị chặn kèm lý do, giảm còn 4 thì bán được', async ({ page, request, browser }) => {
  await (await client(request))('/api/v1/kiot/ton-kho/kiem-ke', { kho: 'KTONZ', lines: [{ item_id: await itemId(h.sku), counted: '10' }] });
  // Kế toán: tổng 10, Z 6, khớp tồn Kiot (lệch 0)
  await query("INSERT INTO kiot_ton_hoa_don (tenant_id, kho, item_id, tong, z, lech, z_da_ghi, hoi_luc) VALUES (9001, 'KTONZ', $1, 10, 6, 0, 0, now())", [await itemId(h.sku)]);
  await open(page, 'TONZ');
  await scan(page, h.barcode);
  const dong = row(page, h.name), ton = dong.locator('td').filter({ has: page.getByRole('button', { name: new RegExp(`^Xem tồn ${h.sku}`) }) }), sl = dong.getByLabel(/^Số lượng/);
  await expect(ton).toHaveText('10');

  const chu = await (await browser.newContext()).newPage(), muc = chu.getByRole('region', { name: 'Tồn có hoá đơn' }), cn = muc.locator('tbody tr').filter({ hasText: 'CNTONZ' });
  await open(chu, 'TONZ', CHU);
  await chu.goto('/#/thiet-lap/ton-hoa-don');
  await expect(cn).toContainText('Đang tắt');
  await cn.getByRole('button', { name: 'Bật tồn có hoá đơn ở CNTONZ' }).click();
  await chu.getByRole('dialog').getByRole('button', { name: /bật/i }).click();
  await expect(cn).toContainText('Đã bật, chưa nối Kế toán nên chưa chặn');
  await expect(cn.getByRole('button', { name: 'Tắt tồn có hoá đơn ở CNTONZ' })).toBeVisible();

  await page.reload();
  await expect(ton).toHaveText('4 (+6 Z)');
  await dong.getByLabel(/^Đơn vị tính/).selectOption(h.loc.unit);
  await expect(ton).toHaveText('1 (+1 Z)');
  await dong.getByLabel(/^Đơn vị tính/).selectOption(h.unit);
  await sl.fill('6'); await sl.press('Enter');
  await expect(ton).toHaveAttribute('data-out', 'true');
  await page.keyboard.press('F7'); await confirm(page).click();
  await expect(page.getByRole('alert').filter({ hasText: 'Bán quá tồn có hoá đơn' }).first()).toContainText(h.name);
  expect(await salesOf('TONZ')).toHaveLength(0);
  await page.keyboard.press('Escape');
  await sl.fill('4'); await sl.press('Enter');
  await expect(ton).not.toHaveAttribute('data-out');
  await page.keyboard.press('F7'); await confirm(page).click();
  await expect(receipt(page)).toBeVisible();
  expect(await salesOf('TONZ')).toHaveLength(1);
  await chu.context().close();
});
