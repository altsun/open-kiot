// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 02:02 AM Johnny Chu - Chu Hoàng Anh] L4-LECH-TON — E2E chặn bán khi lệch tồn: chủ bật và nạp bản đối chiếu, thu ngân giải trình, cân hàng rồi bán tiếp.
import { expect, test } from '@playwright/test';
import { query, salesOf } from './csdl';
import { confirm, HANG, open, receipt, row, scan } from './mau';

const CHU = 'chu-lech-ton@vi-du.test', LTA = 'LTA' as never; // quầy, kho, chi nhánh riêng của ca này
test.beforeAll(async () => {
  await query(`INSERT INTO users (tenant_id, email, full_name, password_hash, role, password_set_at) SELECT tenant_id, $1, 'Chủ', password_hash, 'owner', now() FROM users WHERE email = 'quan-ly@vi-du.test' ON CONFLICT DO NOTHING`, [CHU]);
  await query("INSERT INTO kiot_quay (tenant_id, code, name, kho, chi_nhanh, created_by) VALUES (9001, 'LTA', 'Quầy LTA', 'KLT', 'CNLT', 'e2e')");
  await query("INSERT INTO kiot_stock_balance (tenant_id, item_id, kho, qty_base) SELECT tenant_id, id, 'KLT', CASE code WHEN $1 THEN 20 ELSE 7 END FROM cc_items WHERE tenant_id = 9001 AND code IN ($1, $2)", [HANG.ao.sku, HANG.mu.sku]);
});
test.afterAll(async () => { await query('UPDATE kiot_chan_ban_lech_ton SET bat = false WHERE tenant_id = 9001'); await query("UPDATE kiot_quay SET archived_at = now() WHERE tenant_id = 9001 AND code = 'LTA'"); });

test('chủ bật chặn bán và nạp bản đối chiếu; thu ngân bị chặn, giải trình, cân hàng rồi bán tiếp với đúng giỏ cũ', async ({ page, browser }) => {
  await open(page, LTA, CHU);
  await page.goto('/#/thiet-lap/lech-ton');
  await expect(page.getByText('Chi nhánh này không bật chặn bán khi lệch tồn.')).toBeVisible();
  const luat = page.getByRole('form', { name: 'Chặn bán khi lệch tồn' }), nap = page.getByRole('form', { name: 'Nạp bản đối chiếu' });
  await luat.getByLabel('Bật chặn bán').check();
  await luat.getByLabel('Áp dụng cho').selectOption({ label: 'Chỉ các chi nhánh dưới đây' });
  await luat.getByLabel('Mã chi nhánh').fill('cnlt');
  await luat.getByLabel('Chặn cả ngoài khung').check();
  await luat.getByRole('button', { name: 'Lưu' }).click();
  await expect(page.getByText('Chưa có bản đối chiếu tồn nào.')).toBeVisible();
  await nap.getByLabel('Tên bản đối chiếu').fill('Kho cũ sáng nay');
  await nap.getByLabel('Chốt số lúc').fill('2026-12-28T06:00');
  await nap.getByLabel('Dán từ bảng tính').fill(`KLT\t${HANG.ao.sku}\t18\nKLT\t${HANG.mu.sku}\tx`);
  await expect(nap.getByRole('alert')).toContainText('Dòng 2 chưa đúng');
  await expect(nap.getByRole('button', { name: 'Nạp' })).toBeDisabled();
  await nap.getByLabel('Dán từ bảng tính').fill(`KLT\t${HANG.ao.sku}\t18\nKLT\t${HANG.mu.sku}\t10\nKLT\tMA-LA\t1`);
  await nap.getByRole('button', { name: 'Nạp' }).click();
  await expect(nap.getByRole('status')).toHaveText('Đã nạp 2 dòng của kho KLT. Bỏ qua 1 mã không có ở Kiot: MA-LA');

  const quay = await (await browser.newContext()).newPage();
  await open(quay, LTA);
  await scan(quay, HANG.ao.barcode);
  await quay.keyboard.press('F7');
  await confirm(quay).click();
  await expect(quay.getByRole('alert').filter({ hasText: 'Kho KLT còn 2 mặt hàng lệch với bản đối chiếu "Kho cũ sáng nay" chưa giải trình' }).first()).toBeVisible();
  expect(await salesOf('LTA')).toHaveLength(0);
  await quay.goto('/#/thiet-lap/lech-ton');
  await expect(quay.getByText('Kho KLT còn 2 mặt hàng lệch chưa giải trình: quầy chưa bán được.')).toBeVisible();
  await expect(quay.getByRole('form')).toHaveCount(0); // thu ngân không thấy công tắc và chỗ nạp
  await expect(quay.locator('.ks-lines tbody tr')).toHaveText([/Mũ len.*10.*7.*-3/, /Áo sơ mi bé.*18.*20.*2/]);
  await quay.getByLabel('Giải trình Mũ len').fill('Rách ba cái');
  await quay.getByLabel('Giải trình chung').fill('Đếm lại tối qua');
  await expect(quay.getByText('Đã lưu giải trình').first()).toBeVisible();
  await quay.getByLabel('Giải trình Mũ len').focus();
  await expect(quay.getByText('Đã lưu giải trình')).toHaveCount(2);
  await quay.reload();
  await expect(quay.getByLabel('Giải trình Mũ len')).toHaveValue('Rách ba cái');
  await expect(quay.getByLabel('Giải trình chung')).toHaveValue('Đếm lại tối qua');
  await quay.getByRole('button', { name: 'Tạo phiếu cân hàng' }).click();
  await quay.getByRole('dialog').getByRole('button', { name: /tạo phiếu cân hàng/i }).click();
  await expect(quay.getByText('Kho KLT đã giải trình cho bản đối chiếu này.')).toBeVisible();
  expect((await query("SELECT i.code, b.qty_base::int AS q FROM kiot_stock_balance b JOIN cc_items i ON i.id = b.item_id WHERE b.tenant_id = 9001 AND b.kho = 'KLT' ORDER BY i.code"))).toEqual([{ code: HANG.ao.sku, q: 18 }, { code: HANG.mu.sku, q: 10 }]);

  await quay.goto('/#/ban-hang');
  await expect(row(quay, HANG.ao.name)).toBeVisible();
  await quay.keyboard.press('F7');
  await confirm(quay).click();
  await expect(receipt(quay)).toBeVisible();
  expect(await salesOf('LTA')).toHaveLength(1);
  await quay.context().close();
});
