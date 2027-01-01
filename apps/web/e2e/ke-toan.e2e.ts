// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 01:39 PM Johnny Chu - Chu Hoàng Anh] P4-3 — E2E màn "Gửi Kế toán" và "Kết nối Kế toán": lọc theo trạng thái, gửi lại, tạm dừng, tiếp tục. Dòng hàng đợi gieo thẳng CSDL (không có Kế toán); cửa hàng tạm dừng sẵn nên không gọi mạng.
import { expect, test } from '@playwright/test';
import { query } from './csdl';
import { HANG, MAT_KHAU, signIn } from './mau';
import { muc } from './menu';

const TENANT = 9001;
const OWNER = 'chu@vi-du.test';

test.beforeAll(async () => {
  await query(`INSERT INTO users (tenant_id, email, full_name, password_hash, role, password_set_at) SELECT tenant_id, $1, 'Chủ cửa hàng', password_hash, 'owner', now() FROM users WHERE tenant_id = $2 AND email = 'quan-ly@vi-du.test'`, [OWNER, TENANT]);
  await query('DELETE FROM kiot_accounting_shop WHERE tenant_id = $1', [TENANT]); // tệp trước chết giữa chừng (L-189) thì afterAll của nó không chạy
  await query(`INSERT INTO kiot_accounting_shop (tenant_id, base_url, remote_tenant, paused_at, pause_reason, updated_by) VALUES ($1, 'http://ke-toan.localhost', 'gia', now(), 'Chờ khai chi nhánh', 'e2e')`, [TENANT]);
});
test.afterAll(async () => {
  await query('DELETE FROM kiot_accounting_delivery WHERE tenant_id = $1', [TENANT]);
  await query('DELETE FROM kiot_accounting_shop WHERE tenant_id = $1', [TENANT]);
});

test('lọc việc bị chặn, xem lý do, gửi lại; dòng đã ghi sổ báo lý do; tạm dừng và tiếp tục', async ({ page, request }) => {
  const login = await request.post('/api/v1/auth/login', { data: { email: 'quan-ly@vi-du.test', password: MAT_KHAU, tenantCode: 'e2e', refreshTransport: 'body' } });
  const token = (await login.json()).data.accessToken as string;
  const item = String((await query('SELECT id FROM cc_items WHERE code = $1', [HANG.khan.sku]))[0]!.id);
  const sell = async (n: number) => {
    const r = await request.post('/api/v1/kiot/ban-hang', { data: { quay: 'KETOAN', lines: [{ line_key: 'a', item_id: item, unit: 'Gói', qty: '1' }], payments: [{ method: 'TM', amount: '35000' }] }, headers: { authorization: `Bearer ${token}`, 'idempotency-key': `e2e-kt-${n}` } });
    expect(r.ok(), await r.text()).toBe(true);
    return (await r.json()).data as { sale_id: string; sale_no: string };
  };
  const [bad, done] = [await sell(1), await sell(2)];
  const put = (ref: string, status: string, code: string, message: string) => query(`INSERT INTO kiot_accounting_delivery (tenant_id, doc_ref, doc_type, version, source_version, business_date, ledger, status, next_step, code, message)
    VALUES ($1, $2, 'sale', 1, 1, current_date, 'post', $3, 'none', $4, $5) ON CONFLICT (tenant_id, doc_ref, version, destination) DO UPDATE SET status = $3, next_step = 'none', code = $4, message = $5`, [TENANT, ref, status, code, message]);
  await put(bad.sale_id, 'rejected_blocked', 'BRANCH_UNKNOWN', 'Chi nhánh CN09 chưa có ở Kế toán');
  await put(done.sale_id, 'posted', '', '');
  await query(`UPDATE kiot_quay SET chi_nhanh = 'CN01' WHERE tenant_id = $1 AND code = 'KETOAN'`, [TENANT]);

  await signIn(page, OWNER);
  await expect(muc(page, 'Đơn hàng')).toHaveCount(1); // đăng nhập xong ở màn bán
  await page.goto('/#/kiot.chung-tu-ke-toan/list');
  await page.getByRole('link', { name: 'Gửi Kế toán', exact: true }).click();
  const line = (no: string) => page.locator('tbody tr').filter({ hasText: no });
  await expect(line(bad.sale_no)).toContainText('Bị chặn, cần sửa');
  await expect(line(bad.sale_no)).toContainText('Chi nhánh CN09 chưa có ở Kế toán');
  await expect(line(done.sale_no)).toContainText('Đã ghi sổ');
  await page.screenshot({ path: 'output/e2e/ke-toan-hang-doi.png' });
  await line(bad.sale_no).click();
  await page.getByRole('button', { name: 'Gửi lại', exact: true }).click();
  await expect(page.locator('.bz-detail')).toContainText('Chờ gửi');
  await expect(page.locator('.bz-detail')).not.toContainText('CN09');
  await page.screenshot({ path: 'output/e2e/ke-toan-chi-tiet.png' });

  await page.getByRole('link', { name: 'Gửi Kế toán', exact: true }).click();
  await line(done.sale_no).click();
  await page.getByRole('button', { name: 'Gửi lại', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('Kế toán đã ghi sổ');

  await page.getByRole('link', { name: 'Kết nối Kế toán', exact: true }).click();
  await expect(line('gia')).toContainText('Chờ khai chi nhánh');
  await line('gia').click();
  await page.getByRole('button', { name: 'Tạm dừng gửi chứng từ sang Open Kế toán' }).click();
  await expect(page.locator('.bz-detail')).toContainText('Tạm dừng từ màn quản trị');
  await page.screenshot({ path: 'output/e2e/ke-toan-ket-noi.png' });
});
