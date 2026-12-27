// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 10:00 AM Johnny Chu - Chu Hoàng Anh] POS-CA — ca bán theo quầy, HTTP thật trên PostgreSQL (OpenPOS /pos/shifts/*, máy chủ open-ketoan pos.shift.*):
//   mở ca (một ca mở mỗi quầy, hai người mở cùng lúc chỉ một thành), xem ca + số liệu, chốt ca đếm két theo mệnh giá (lệch ⇒ 400), chênh lệch,
//   ca đã chốt ⇒ 409, gửi lại cùng khoá ⇒ cùng biên bản, bắt buộc mở ca trước khi bán, quyền, cửa hàng khác.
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
const RUN = Date.now().toString(36).toUpperCase();
const A = 950000 + (Date.now() % 9000) * 2, B = A + 1;
const K = { qlA: 'kiotca_ql_a_000000000000', tnA: 'kiotca_tn_a_000000000000', xemA: 'kiotca_xem_a_00000000000', qlB: 'kiotca_ql_b_000000000000' };
const KHO = `K${RUN}`.slice(0, 20), QUAY = `CA${RUN}`.slice(0, 20), QUAY2 = `CB${RUN}`.slice(0, 20);
let seq = 0;
let ITEM = '';
const req = (method: 'GET' | 'POST' | 'PUT', path: string, key: string, body?: unknown, idem?: string) =>
  app.inject({ method, url: path, headers: { 'x-api-key': key, ...(method === 'GET' ? {} : { 'idempotency-key': idem ?? `ca-${RUN}-${++seq}` }) }, ...(body ? { payload: body as object } : {}) });
const open = (key: string, quay: string, cash: string, idem?: string) => req('POST', '/api/v1/kiot/ca/mo', key, { quay, opening_cash: cash }, idem);
const current = (key: string, quay: string) => req('GET', `/api/v1/kiot/ca?quay=${quay}`, key);
const close = (key: string, body: object, idem?: string) => req('POST', '/api/v1/kiot/ca/chot', key, body, idem);
const sell = (key: string, quay: string, payments: object[]) => req('POST', '/api/v1/kiot/ban-hang', key, { quay, lines: [{ line_key: '1', item_id: ITEM, qty: '1' }], payments });
const has = (r: { json: () => unknown }, code: string) => JSON.stringify(r.json()).includes(code);

beforeAll(async () => {
  const { migrateInstance } = await import('../src/migrate.js');
  await migrateInstance(() => {});
  const c = new pg.Client({ connectionString: url });
  await c.connect();
  try {
    for (const id of [A, B]) {
      await c.query('INSERT INTO tenants (id, code, name) VALUES ($1, $2, $2) ON CONFLICT (id) DO NOTHING', [id, `ca-test-${id}`]);
      for (const q of [QUAY, QUAY2]) await c.query(`INSERT INTO kiot_quay (tenant_id, code, name, kho, created_by) VALUES ($1, $2, 'Quầy', $3, 'test')`, [id, q, KHO]);
    }
  } finally { await c.end(); }
  const { createKiotServer } = await import('../src/server.js');
  server = await createKiotServer();
  app = server.app;
  const { registerApiKeyResolver, rolePermissions } = await import('@bizcity/platform/core/auth');
  const ql = new Set([...rolePermissions('kiot_quan_ly'), 'kiot:cau-hinh-sua']);
  const who: Record<string, [number, string, Set<string>]> = {
    [K.qlA]: [A, 'kiot_quan_ly', ql], [K.tnA]: [A, 'kiot_thu_ngan', rolePermissions('kiot_thu_ngan') as Set<string>],
    [K.xemA]: [A, 'xem', new Set(['kiot:ban-hang-xem'])], [K.qlB]: [B, 'kiot_quan_ly', ql],
  };
  registerApiKeyResolver({ prefix: 'kiotca_', async resolve(_r, k) {
    const w = who[k];
    return w ? ({ tenantId: String(w[0]), actor: `user:${k}`, actorName: w[1], kind: 'user', role: w[1], permissions: w[2] } as never) : null;
  } });
  const r = await req('POST', '/api/v1/catalog/item', K.qlA, { code: `NUOC${RUN}`, name: 'Nước suối', uom: 'Chai' });
  ITEM = String(r.json().data.item_id ?? r.json().data.id);
  expect((await req('POST', '/api/v1/kiot/hang-ban', K.qlA, { item_id: ITEM, tax_code: 'R08' })).statusCode).toBe(200);
  expect((await req('POST', '/api/v1/kiot/gia', K.qlA, { item_id: ITEM, unit: 'Chai', kho: '', gia: '100000' })).statusCode).toBe(200);
  expect((await req('POST', '/api/v1/kiot/ton-kho/kiem-ke', K.qlA, { kho: KHO, lines: [{ item_id: ITEM, counted: '50' }] })).statusCode).toBe(201);
});

afterAll(async () => { await server?.close(); });

describe('POS-CA ca bán theo quầy', () => {
  let caId = '';

  it('chưa mở ca ⇒ xem ca 404; người chỉ có quyền xem không mở được ca (403)', async () => {
    expect((await current(K.tnA, QUAY)).statusCode).toBe(404);
    expect((await open(K.xemA, QUAY, '500000')).statusCode).toBe(403);
  });

  it('thu ngân mở ca; gửi lại cùng khoá ⇒ cùng ca; mở lần hai ⇒ 409 SHIFT_ALREADY_OPEN', async () => {
    const r = await open(K.tnA, QUAY, '500000', `ca-${RUN}-mo`);
    expect(r.statusCode, r.body).toBe(201);
    const d = r.json().data;
    expect(d).toMatchObject({ quay: QUAY, status: 'open', opening_cash: '500000', order_count: 0, expected_cash: '500000' });
    caId = d.ca_id;
    expect((await open(K.tnA, QUAY, '500000', `ca-${RUN}-mo`)).json().data.ca_id).toBe(caId);
    const again = await open(K.qlA, QUAY, '100000');
    expect(again.statusCode).toBe(409);
    expect(has(again, 'SHIFT_ALREADY_OPEN')).toBe(true);
  });

  it('hai người mở ca cùng lúc ở một quầy: chỉ một ca thành', async () => {
    const rs = await Promise.all([open(K.tnA, QUAY2, '1000'), open(K.qlA, QUAY2, '2000')]);
    expect(rs.map((r) => r.statusCode).sort()).toEqual([201, 409]);
    const id = rs.find((r) => r.statusCode === 201)!.json().data.ca_id;
    expect((await close(K.qlA, { ca_id: id, counted_cash: rs.find((r) => r.statusCode === 201)!.json().data.opening_cash })).statusCode).toBe(200);
  });

  it('bán trong ca: két phải có = đầu ca + tiền mặt bán (đã trừ thối), QR không vào két', async () => {
    expect((await sell(K.tnA, QUAY, [{ method: 'TM', amount: '100000', tendered: '200000' }])).statusCode).toBe(201);
    expect((await sell(K.tnA, QUAY, [{ method: 'TM', amount: '40000' }, { method: 'QR', amount: '60000' }])).statusCode).toBe(201);
    const d = (await current(K.tnA, QUAY)).json().data;
    expect(d).toMatchObject({ order_count: 2, total: '200000', cash_sales: '140000', expected_cash: '640000' });
    expect(d.by_payment).toEqual([{ method: 'TM', amount: '140000' }, { method: 'QR', amount: '60000' }]);
  });

  it('chốt ca: Σ mệnh giá lệch tiền đếm ⇒ 400 CASH_COUNT_MISMATCH; mệnh giá lạ ⇒ 400; không ghi gì', async () => {
    const bad = await close(K.tnA, { ca_id: caId, counted_cash: '630000', cash_count: [{ denom: 500000, qty: 1 }, { denom: 100000, qty: 1 }] });
    expect(bad.statusCode).toBe(400);
    expect(has(bad, 'CASH_COUNT_MISMATCH')).toBe(true);
    const odd = await close(K.tnA, { ca_id: caId, counted_cash: '300000', cash_count: [{ denom: 300000, qty: 1 }] });
    expect(odd.statusCode).toBe(400);
    expect((await current(K.tnA, QUAY)).json().data.status).toBe('open');
  });

  it('chốt ca đúng: thiếu 10.000 ⇒ chênh lệch −10.000, biên bản lưu; gửi lại cùng khoá ⇒ cùng biên bản; chốt lần hai ⇒ 409', async () => {
    const body = { ca_id: caId, counted_cash: '630000', cash_count: [{ denom: 500000, qty: 1 }, { denom: 100000, qty: 1 }, { denom: 20000, qty: 1 }, { denom: 10000, qty: 0 }], cash_other: '10000', note: 'thiếu tiền lẻ' };
    const r = await close(K.tnA, body, `ca-${RUN}-chot`);
    expect(r.statusCode, r.body).toBe(200);
    const rep = r.json().data;
    expect(rep).toMatchObject({ status: 'closed', expected_cash: '640000', counted_cash: '630000', difference: '-10000', order_count: 2, note: 'thiếu tiền lẻ', cash_other: '10000' });
    expect(rep.cash_count).toEqual([{ denom: 500000, qty: 1 }, { denom: 100000, qty: 1 }, { denom: 20000, qty: 1 }]);
    expect((await close(K.tnA, body, `ca-${RUN}-chot`)).json().data.closed_at).toBe(rep.closed_at);
    const twice = await close(K.tnA, { ca_id: caId, counted_cash: '640000' });
    expect(twice.statusCode).toBe(409);
    expect(has(twice, 'SHIFT_CLOSED')).toBe(true);
    expect((await current(K.tnA, QUAY)).statusCode).toBe(404);
  });

  it('bắt buộc mở ca: thu ngân không bật được; bật ⇒ quầy chưa mở ca không bán (SHIFT_REQUIRED); mở ca ⇒ bán được', async () => {
    expect((await req('PUT', '/api/v1/kiot/ca/bat-buoc', K.tnA, { require_shift: true, reason: 'thử POS-CA' })).statusCode).toBe(403);
    expect((await req('PUT', '/api/v1/kiot/ca/bat-buoc', K.qlA, { require_shift: true, reason: 'thử POS-CA' })).json().data).toEqual({ require_shift: true });
    const no = await sell(K.tnA, QUAY, [{ method: 'TM', amount: '100000' }]);
    expect(no.statusCode).toBe(409);
    expect(has(no, 'SHIFT_REQUIRED')).toBe(true);
    const o = (await open(K.tnA, QUAY, '0')).json().data;
    expect((await sell(K.tnA, QUAY, [{ method: 'TM', amount: '100000' }])).statusCode).toBe(201);
    expect((await close(K.tnA, { ca_id: o.ca_id, counted_cash: '100000' })).json().data.difference).toBe('0');
    expect((await req('PUT', '/api/v1/kiot/ca/bat-buoc', K.qlA, { require_shift: false, reason: 'trả lại' })).json().data.require_shift).toBe(false);
    expect((await sell(K.tnA, QUAY, [{ method: 'TM', amount: '100000' }])).statusCode).toBe(201);
  });

  it('cửa hàng B không thấy, không chốt được ca của cửa hàng A', async () => {
    const o = (await open(K.tnA, QUAY, '1000')).json().data;
    expect((await current(K.qlB, QUAY)).statusCode).toBe(404);
    expect((await close(K.qlB, { ca_id: o.ca_id, counted_cash: '1000' })).statusCode).toBe(404);
    expect((await close(K.tnA, { ca_id: o.ca_id, counted_cash: '1000' })).statusCode).toBe(200);
  });
});
