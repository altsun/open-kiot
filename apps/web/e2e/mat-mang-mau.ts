// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-31 08:09 PM Johnny Chu - Chu Hoàng Anh] L1-MAT-MANG-3 — phần dùng chung của các E2E bán khi mất mạng.
import { expect, type APIRequestContext, type Page } from '@playwright/test';
import { query } from './csdl';
import { MAT_KHAU, open } from './mau';

export const DON = /\/api\/v1\/kiot\/ban-mat-mang\/don$/;
const CHU = 'chu-mat-mang@vi-du.test';
export async function congTac(request: APIRequestContext, on: boolean) {
  // chỉ người có quyền sửa cấu hình cửa hàng mới bật được công tắc
  await query(`INSERT INTO users (tenant_id, email, full_name, password_hash, role, password_set_at) SELECT tenant_id, $1, 'Chủ', password_hash, 'owner', now() FROM users WHERE email = 'quan-ly@vi-du.test' ON CONFLICT DO NOTHING`, [CHU]);
  await query('DELETE FROM auth_throttle');
  const d = (await (await request.post('/api/v1/auth/login', { data: { email: CHU, password: MAT_KHAU, tenantCode: 'e2e', refreshTransport: 'body' } })).json()).data as { accessToken: string };
  const r = await request.put('/api/v1/kiot/ban-mat-mang/cong-tac', { data: { on, reason: 'ca thử tự động' }, headers: { authorization: `Bearer ${d.accessToken}`, 'idempotency-key': `mm-${on}-${Date.now()}` } });
  expect(r.ok(), await r.text()).toBe(true);
}

/** Vào quầy và chờ máy giữ đủ gói với dải số. */
export async function sanSang(page: Page, quay: Parameters<typeof open>[1]) {
  const dai = page.waitForResponse((r) => r.url().includes('/ban-mat-mang/dai-so') && r.ok());
  await open(page, quay);
  await dai;
  await page.waitForTimeout(300); // dải số ghi xuống IndexedDB sau khi có trả lời, màn không có dấu hiệu nào để chờ
}
export const dai = (page: Page) => page.getByTestId('offline');
