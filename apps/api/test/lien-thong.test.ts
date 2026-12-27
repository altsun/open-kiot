// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 09:39 AM Johnny Chu - Chu Hoàng Anh] SR-K2A — một app, hai cách cài (ADR-0009), HTTP thật trên PostgreSQL:
//   cài một mình: quản trị Kiot tự quản người dùng / vai, cửa nhận quyền từ chối (NOT_CONNECTED);
//   nối Open Kế toán: ghi tay bị chặn (AXIS_MANAGED_BY_ERP), lệnh cấp quyền áp theo (sub, version) — trùng, cũ, xung đột, vai lạ;
//   khoá ở Kế toán ⇒ tắt tài khoản, thu hồi phiên, đăng nhập lại bị từ chối; cửa hàng khác không bị ảnh hưởng.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import pg from 'pg';

const url = process.env.TEST_DATABASE_URL ?? 'postgres://kiot:kiot-dev@127.0.0.1:55530/kiot_test';
if (!/test/.test(new URL(url).pathname)) throw new Error(`Từ chối chạy test trên CSDL không phải test: ${url}`);
process.env.DATABASE_URL = url;
process.env.KIOT_APP_ROLE = 'kiot_app';
process.env.DB_SET_ROLE = 'kiot_app';
process.env.BIZCITY_INSTANCE = 'kiot-test';
process.env.JWT_SECRET ??= 'kiot-test-secret-khong-dung-o-ban-that';

type Server = Awaited<ReturnType<typeof import('../src/server.js').createKiotServer>>;
let server: Server;
let app: Server['app'];
const RUN = Date.now().toString(36);
const A = 960000 + (Date.now() % 9000) * 2, B = A + 1;
const CODE_A = `lt-a-${RUN}`;
const PW = 'Mat-khau-thu-123!';
const TN = `thu-ngan-lt-${RUN}@vi-du.test`;
const SUB = `wp:${Date.now() % 1e9}`;
const K = { adA: 'kiotlt_ad_a_000000000000', erpA: 'kiotlt_erp_a_00000000000', qlA: 'kiotlt_ql_a_000000000000', adB: 'kiotlt_ad_b_000000000000', erpB: 'kiotlt_erp_b_00000000000' };
let seq = 0;
let TN_ID = '';
const req = (method: 'GET' | 'POST' | 'PUT', path: string, key: string, body?: unknown) =>
  app.inject({ method, url: path, headers: { 'x-api-key': key, ...(method === 'GET' ? {} : { 'idempotency-key': `lt-${RUN}-${++seq}` }) }, ...(body ? { payload: body as object } : {}) });
const setAxis = (key: string, axis: 'users' | 'roles', to: 'app' | 'erp') => req('PUT', '/api/v1/kiot/lien-thong', key, { axis, to, reason: 'thử SR-K2A' });
const grant = (key: string, version: number, roles: string[], status: 'active' | 'locked' = 'active', sub = SUB) =>
  req('POST', '/api/v1/kiot/lien-thong/cap-quyen', key, { sub, version, status, roles });
const login = () => app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { email: TN, password: PW, tenantCode: CODE_A, refreshTransport: 'body' } });
const lockUser = (key: string) => req('POST', `/api/v1/users/${TN_ID}/lock`, key, { reason: 'thử chặn trục' });

beforeAll(async () => {
  const { migrateInstance } = await import('../src/migrate.js');
  await migrateInstance(() => {});
  const { hashPassword } = await import('@bizcity/platform/core/security/password');
  const c = new pg.Client({ connectionString: url });
  await c.connect();
  try {
    for (const id of [A, B]) await c.query('INSERT INTO tenants (id, code, name) VALUES ($1, $2, $2) ON CONFLICT (id) DO NOTHING', [id, id === A ? CODE_A : `lt-b-${RUN}`]);
    const r = await c.query(`INSERT INTO users (tenant_id, email, full_name, password_hash, role, password_set_at, external_sub) VALUES ($1, $2, 'Thu ngân', $3, 'kiot_thu_ngan', now(), $4) RETURNING id::text`,
      [A, TN, await hashPassword(PW), SUB]);
    TN_ID = r.rows[0].id;
  } finally { await c.end(); }
  const { createKiotServer } = await import('../src/server.js');
  server = await createKiotServer();
  app = server.app;
  const { registerApiKeyResolver, rolePermissions } = await import('@bizcity/platform/core/auth');
  const owner = new Set([...rolePermissions('owner'), 'kiot:cau-hinh-sua', 'kiot:cau-hinh-xem']);
  const erp = new Set(['kiot:lien-thong-nhan']);
  const who: Record<string, [number, string, Set<string>]> = {
    [K.adA]: [A, 'owner', owner], [K.erpA]: [A, 'erp', erp], [K.qlA]: [A, 'kiot_quan_ly', rolePermissions('kiot_quan_ly') as Set<string>],
    [K.adB]: [B, 'owner', owner], [K.erpB]: [B, 'erp', erp],
  };
  registerApiKeyResolver({ prefix: 'kiotlt_', async resolve(_r, k) {
    const w = who[k];
    return w ? ({ tenantId: String(w[0]), actor: `user:${k}`, actorName: w[1], kind: 'user', role: w[1], permissions: w[2] } as never) : null;
  } });
});

afterAll(async () => { await server?.close(); });
// nạp sau khi đặt DATABASE_URL (import tĩnh kéo lõi lên trước, nối nhầm CSDL)
let Q: typeof import('../src/lien-thong/quyen.js');
beforeAll(async () => { Q = await import('../src/lien-thong/quyen.js'); });

describe('SR-K2A luật thuần', () => {
  it('áp theo phiên bản: mới ⇒ apply, cũ ⇒ stale, trùng ⇒ duplicate / conflict', () => {
    const h = (r: string[]) => Q.grantHash({ sub: 'wp:1', version: 2, status: 'active', roles: r });
    expect(Q.decideGrant(null, { version: 1, payloadHash: h([]) })).toBe('apply');
    expect(Q.decideGrant({ version: 2, payloadHash: h(['a']) }, { version: 3, payloadHash: h([]) })).toBe('apply');
    expect(Q.decideGrant({ version: 2, payloadHash: h(['a']) }, { version: 1, payloadHash: h(['a']) })).toBe('stale');
    expect(Q.decideGrant({ version: 2, payloadHash: h(['a', 'b']) }, { version: 2, payloadHash: h(['b', 'a', 'a']) })).toBe('duplicate');
    expect(Q.decideGrant({ version: 2, payloadHash: h(['a']) }, { version: 2, payloadHash: h(['b']) })).toBe('conflict');
  });
  it('quyền suy từ vai Kiot; khoá ⇒ rỗng; vai của app khác ⇒ lỗi', () => {
    expect(Q.permsOfGrant({ status: 'active', roles: ['kiot_thu_ngan'] })).toContain('kiot:ban-hang-lap');
    expect(Q.permsOfGrant({ status: 'locked', roles: ['kiot_quan_ly'] })).toEqual([]);
    expect(() => Q.permsOfGrant({ status: 'active', roles: ['owner'] })).toThrow(/UNKNOWN_ROLE/);
  });
});

describe('SR-K2A Kiot cài một mình hoặc nối Open Kế toán', () => {
  it('mặc định cài một mình: chế độ standalone, khoá người dùng đi thẳng vào luật của lõi, cửa nhận quyền từ chối', async () => {
    expect((await req('GET', '/api/v1/kiot/lien-thong', K.adA)).json().data).toEqual({ mode: 'standalone', users: 'app', roles: 'app' });
    const lk = await lockUser(K.adA);
    // đi tới luật của chính lõi (khoá người dùng cần nhập lại mật khẩu), không bị Kiot chặn theo trục
    expect(JSON.stringify(lk.json())).not.toContain('AXIS_MANAGED_BY_ERP');
    expect(JSON.stringify(lk.json())).toContain('AUTH_STEP_UP_REQUIRED');
    const g = await grant(K.erpA, 1, ['kiot_thu_ngan']);
    expect(g.statusCode).toBe(409);
    expect(JSON.stringify(g.json())).toContain('NOT_CONNECTED');
  });

  it('chỉ quản trị có kiot:cau-hinh-sua đổi được chủ quản; chỉ khoá máy liên thông gửi được lệnh cấp quyền', async () => {
    expect((await setAxis(K.qlA, 'users', 'erp')).statusCode).toBe(403);
    expect((await grant(K.qlA, 1, ['kiot_thu_ngan'])).statusCode).toBe(403);
  });

  it('giao trục tài khoản nhưng giữ trục vai: Kế toán khoá được, không gán vai được (AXIS_NOT_ERP)', async () => {
    expect((await setAxis(K.adA, 'users', 'erp')).json().data).toMatchObject({ mode: 'mixed', users: 'erp', roles: 'app' });
    const g = await grant(K.erpA, 1, ['kiot_thu_ngan']);
    expect(g.statusCode).toBe(409);
    expect(JSON.stringify(g.json())).toContain('AXIS_NOT_ERP');
    const lk = await lockUser(K.adA);
    expect(lk.statusCode).toBe(409);
    expect(JSON.stringify(lk.json())).toContain('AXIS_MANAGED_BY_ERP');
  });

  it('nối đủ: gán vai tay bị chặn; lệnh cấp quyền áp một lần, trùng / cũ / xung đột / vai lạ xử lý đúng', async () => {
    expect((await setAxis(K.adA, 'roles', 'erp')).json().data).toMatchObject({ mode: 'connected' });
    const asg = await req('POST', `/api/v1/users/${TN_ID}/roles`, K.adA, { role: 'kiot_quan_ly', reason: 'thử chặn trục' });
    expect(asg.statusCode).toBe(409);
    expect(JSON.stringify(asg.json())).toContain('AXIS_MANAGED_BY_ERP');

    const g1 = (await grant(K.erpA, 1, ['kiot_thu_ngan'])).json().data;
    expect(g1).toMatchObject({ result: 'applied', version: 1, status: 'active', roles: ['kiot_thu_ngan'] });
    expect(g1.perms).toContain('kiot:ban-hang-lap');
    expect(g1.perms).not.toContain('kiot:gia-sua');
    expect((await grant(K.erpA, 1, ['kiot_thu_ngan'])).json().data.result).toBe('duplicate');
    const conflict = await grant(K.erpA, 1, ['kiot_quan_ly']);
    expect(conflict.statusCode).toBe(409);
    expect(JSON.stringify(conflict.json())).toContain('VERSION_CONFLICT');
    expect((await grant(K.erpA, 3, ['kiot_quan_ly'])).json().data).toMatchObject({ result: 'applied', version: 3 });
    expect((await grant(K.erpA, 2, ['kiot_thu_ngan'])).json().data).toMatchObject({ result: 'stale', version: 3, roles: ['kiot_quan_ly'] });
    expect((await grant(K.erpA, 4, ['owner'])).statusCode).toBe(400);
    const q = (await req('GET', `/api/v1/kiot/lien-thong/quyen-cua?sub=${encodeURIComponent(SUB)}`, K.adA)).json().data;
    expect(q).toMatchObject({ granted: true, version: 3, status: 'active', roles: ['kiot_quan_ly'] });
    expect(q.session_perms).toContain('kiot:gia-sua');
    const none = (await req('GET', `/api/v1/kiot/lien-thong/quyen-cua?sub=wp:999999999`, K.adA)).json().data;
    expect(none).toMatchObject({ granted: false, status: 'none', session_perms: [] });
  });

  it('khoá ở Kế toán ⇒ thu hồi phiên đang mở, tắt tài khoản, đăng nhập lại bị từ chối; mở lại ⇒ đăng nhập được', async () => {
    const before = await login();
    expect(before.statusCode, before.body).toBe(200);
    const lk = (await grant(K.erpA, 5, [], 'locked')).json().data;
    expect(lk).toMatchObject({ result: 'applied', status: 'locked', perms: [] });
    expect(lk.sessions_revoked).toBeGreaterThanOrEqual(1);
    expect((await login()).statusCode).not.toBe(200);
    const refresh = await app.inject({ method: 'POST', url: '/api/v1/auth/refresh', payload: { refreshToken: before.json().data.refreshToken, refreshTransport: 'body' } });
    expect(refresh.statusCode).not.toBe(200);
    expect((await grant(K.erpA, 6, ['kiot_thu_ngan'])).json().data.status).toBe('active');
    expect((await login()).statusCode).toBe(200);
  });

  it('cửa hàng khác vẫn cài một mình, không thấy quyền của cửa hàng A', async () => {
    expect((await req('GET', '/api/v1/kiot/lien-thong', K.adB)).json().data.mode).toBe('standalone');
    expect((await grant(K.erpB, 1, ['kiot_thu_ngan'])).statusCode).toBe(409);
    expect((await req('GET', `/api/v1/kiot/lien-thong/quyen-cua?sub=${encodeURIComponent(SUB)}`, K.adB)).json().data.granted).toBe(false);
  });
});
