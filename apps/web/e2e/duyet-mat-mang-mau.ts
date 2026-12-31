// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-31 10:37 PM Johnny Chu - Chu Hoàng Anh] P-OFF-DUYET-MAN — dữ liệu và thao tác chung của các E2E đơn bán lúc mất mạng.
import { expect, type APIRequestContext, type Page } from '@playwright/test';
import { query } from './csdl';
import { HANG, MAT_KHAU, client, dialog, itemId, signIn } from './mau';

export const TENANT = 9001, LAN = 'lan@vi-du.test', QL = 'quan-ly@vi-du.test', QL2 = 'quan-ly-hai@vi-du.test', KT = 'ke-toan-duyet@vi-du.test', CHU = 'chu-mat-mang@vi-du.test', P = '/api/v1/kiot/ban-mat-mang';
export type Json = Record<string, any>;
let seq = 0;
export async function token(r: APIRequestContext, email: string): Promise<string> {
  await query('DELETE FROM auth_throttle');
  return (await (await r.post('/api/v1/auth/login', { data: { email, password: MAT_KHAU, tenantCode: 'e2e', refreshTransport: 'body' } })).json()).data.accessToken as string;
}
/** Đơn lập lúc mất mạng thật: dải số của người bán, gửi bù; máy thu 30.000 một gói khăn giá 35.000. `just`: thu đúng giá. */
export async function offline(r: APIRequestContext, email: string, o: { quay?: string; just?: boolean } = {}): Promise<Json> {
  const post = await client(r, email), quay = o.quay ?? 'DMMA', item = await itemId(HANG.khan.sku), n = ++seq;
  const range = await post(`${P}/dai-so`, { quay, count: 5, device: `may-${n}` }) as Json;
  const cart = { quay, lines: [{ line_key: '1', item_id: item, unit: 'Gói', qty: '1' }] }, q = await post('/api/v1/kiot/ban-hang/bao-gia', cart) as Json, l = q.lines[0], total = o.just ? '35000' : '30000';
  await query('SELECT pg_sleep(0.05)');
  return post(`${P}/don`, { intent_key: `e2e-mm-${Date.now()}-${n}`, range_id: range.range_id, seq: n, bundle_version: 'v1', created_at: new Date().toISOString(), sent_at: new Date().toISOString(), sale_no: range.codes[0], printed_no: range.codes[0], cart,
    result: { total, programs: [], lines: [{ line_key: '1', item_id: item, unit: l.unit, unit_ratio: '1', qty: '1', unit_price_gross: total, discount_gross: '0', tax_code: l.tax_code, is_gift: false, bill_z: l.bill_z, program_ids: [] }] }, payments: [{ method: 'TM', amount: total }] });
}
export const events = async (id: string) => Number((await query(`SELECT count(*)::int AS n FROM event_outbox WHERE subject = $1 AND type = 'kiot.sale.confirmed'`, [id]))[0]!.n);
export const queued = async (id: string) => Number((await query(`SELECT count(*)::int AS n FROM kiot_accounting_delivery WHERE tenant_id = $1 AND doc_ref = $2 AND doc_type = 'sale'`, [TENANT, id]))[0]!.n);
export const status = async (id: string) => String((await query(`SELECT d.review_status AS s FROM kiot_don_mat_mang d JOIN kiot_sale s ON s.id = d.sale_id AND s.tenant_id = d.tenant_id WHERE s.doc_ref = $1`, [id]))[0]!.s);
export async function at(p: Page, email: string, hash = '#/duyet-mat-mang') {
  await signIn(p, email);
  await expect(p.getByRole('navigation', { name: 'Màn hình' })).toBeVisible();
  await p.goto(`/${hash}`);
  await expect(p.getByRole('heading', { name: 'Duyệt đơn mất mạng' })).toBeVisible();
}

// [2027-01-01 04:31 AM Johnny Chu - Chu Hoàng Anh] E2E-DON-CONG-TAC — công tắc ghi ở cả tenants.settings lẫn setting_values (chỉ ghi thêm): bật, tắt bằng đúng lệnh lưu. Xoá tay ở tenants.settings thì công tắc vẫn bật cho mọi ca chạy sau.
async function congTac(r: APIRequestContext, on: boolean): Promise<void> {
  const s = await r.put(`${P}/cong-tac`, { data: { on, reason: 'dựng, dọn ca kiểm' }, headers: { authorization: `Bearer ${await token(r, CHU)}`, 'idempotency-key': `e2e-cong-tac-${Date.now()}-${++seq}` } });
  expect(s.status()).toBe(200);
  expect((await s.json()).data.on).toBe(on);
}
/** Người dùng, chi nhánh và kết nối Kế toán giả cho các ca đơn mất mạng; `on`: bật sẵn công tắc. */
export async function dung(request: APIRequestContext, on: boolean): Promise<void> {
  for (const [email, name, role] of [[QL2, 'Quản lý hai', 'kiot_quan_ly'], [KT, 'Kế toán', 'kiot_ke_toan'], [CHU, 'Chủ mất mạng', 'owner']]) await query(`INSERT INTO users (tenant_id, email, full_name, password_hash, role, password_set_at) SELECT tenant_id, $1, $2, password_hash, $3, now() FROM users WHERE tenant_id = $4 AND email = $5 ON CONFLICT DO NOTHING`, [email, name, role, TENANT, QL]);
  await query(`UPDATE kiot_quay SET chi_nhanh = CASE code WHEN 'DMMA' THEN 'CNMMA' ELSE 'CNMMB' END WHERE tenant_id = $1 AND code IN ('DMMA', 'DMMB')`, [TENANT]);
  // cửa hàng nối Kế toán nhưng đang tạm dừng: chứng từ vào hàng đợi, không gọi mạng
  await query('DELETE FROM kiot_accounting_shop WHERE tenant_id = $1', [TENANT]);
  await query(`INSERT INTO kiot_accounting_shop (tenant_id, base_url, remote_tenant, paused_at, pause_reason, updated_by) VALUES ($1, 'http://ke-toan.localhost', 'gia', now(), 'thử', 'e2e')`, [TENANT]);
  if (on) await congTac(request, true);
}
export async function don({ request }: { request: APIRequestContext }): Promise<void> {
  await query('DELETE FROM kiot_accounting_delivery WHERE tenant_id = $1', [TENANT]);
  await query('DELETE FROM kiot_accounting_shop WHERE tenant_id = $1', [TENANT]);
  await congTac(request, false);
}
export const row = (p: Page, no: string) => p.locator(`tr[data-sale-no="${no}"]`);
export const approve = (p: Page) => dialog(p).getByRole('button', { name: 'Duyệt đơn' });
