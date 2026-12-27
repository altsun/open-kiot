// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-28 02:48 AM Johnny Chu - Chu Hoàng Anh] L4-VAO-MAY-BAN — phiên của người bán sống lâu hơn ca làm việc: máy dùng mỗi ngày không phải đăng nhập lại, bỏ lâu thì phải. Mốc so với open-pos@104b3075:include/class-tmdpos-init.php:619 (60 ngày).
import { afterAll, beforeAll, expect, it } from 'vitest';
import { khung, pgq } from './quy-khung.js';

const A = 1_450_000 + (Date.now() % 9000);
let k: Awaited<ReturnType<typeof khung>>, app: any, EMAIL = '';
const PW = 'Mat-khau-thu-123!';
const goi = (url: string, payload: object) => app.inject({ method: 'POST', url: `/api/v1/auth/${url}`, payload });
const vao = async () => (await goi('login', { email: EMAIL, password: PW, tenantCode: `kiotpc-test-${A}`, refreshTransport: 'body' })).json().data as { refreshToken: string };
/** Cho thời gian trôi qua: lùi mọi mốc của phiên đang mở. */
const troiQua = (ngay: number) => pgq(`UPDATE user_sessions SET created_at = created_at - d.x, last_used_at = last_used_at - d.x, family_started_at = family_started_at - d.x, expires_at = expires_at - d.x
  FROM (SELECT make_interval(days => $2::int) AS x) d WHERE tenant_id = $1 AND revoked_at IS NULL`, [A, ngay], true);

beforeAll(async () => {
  k = await khung('kiotpc', { ql: { tenant: A, role: 'kiot_quan_ly' } }); app = k.app; EMAIL = `tn-${k.RUN.toLowerCase()}@vi-du.test`;
  const { hashPassword } = await import('@bizcity/platform/core/security/password');
  await pgq("INSERT INTO users (tenant_id, email, full_name, password_hash, role, password_set_at) VALUES ($1, $2, 'Thu ngân', $3, 'kiot_thu_ngan', now())", [A, EMAIL, await hashPassword(PW)], true);
});
afterAll(() => k?.dong());

it('mở máy mỗi ngày trong 29 ngày thì không phải đăng nhập lại; bỏ máy quá 14 ngày thì phải', async () => {
  let ve = (await vao()).refreshToken;
  for (let n = 1; n <= 29; n++) {
    await troiQua(1);
    const r = await goi('refresh', { refreshToken: ve });
    expect(r.statusCode, `ngày ${n}`).toBe(200);
    ve = r.json().data.refreshToken;
  }
  const la = (await vao()).refreshToken;
  await troiQua(15);
  expect((await goi('refresh', { refreshToken: la })).statusCode).toBe(401);
});
