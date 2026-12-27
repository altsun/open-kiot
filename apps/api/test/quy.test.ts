// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 11:09 AM Johnny Chu - Chu Hoàng Anh] L4-QUY — sổ quỹ két theo chi nhánh, HTTP thật trên PostgreSQL (open-pos /cash-fund):
//   chưa mở sổ chỉ có ghi tay; ghi khoản (chia hết 1.000, không tương lai, đúng loại), gửi lại cùng khoá ⇒ cùng khoản; cài đặt ngày mở sổ + mốc nhắc;
//   tiền mặt bán / hoàn tự cộng từ ngày mở sổ, chỉ quầy thuộc chi nhánh; nộp ngân hàng; tình trạng quỹ; xoá mềm một lần; CSDL chặn sửa khoản; cửa hàng khác.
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
const K = { qlA: 'kiotqy_ql_a_000000000000', tnA: 'kiotqy_tn_a_000000000000', qlB: 'kiotqy_ql_b_000000000000' };
const KHO = `Q${RUN}`.slice(0, 20), QUAY = `QA${RUN}`.slice(0, 20), QUAY2 = `QB${RUN}`.slice(0, 20), CN = 'CN1';
let seq = 0;
let ITEM = '';
const req = (method: 'GET' | 'POST' | 'PUT', path: string, key: string, body?: unknown, idem?: string) =>
  app.inject({ method, url: path, headers: { 'x-api-key': key, ...(method === 'GET' ? {} : { 'idempotency-key': idem ?? `qy-${RUN}-${++seq}` }) }, ...(body ? { payload: body as object } : {}) });
const open = (key: string, quay: string, cash: string, idem?: string) => req('POST', '/api/v1/kiot/ca/mo', key, { quay, opening_cash: cash }, idem);
const current = (key: string, quay: string) => req('GET', `/api/v1/kiot/ca?quay=${quay}`, key);
const close = (key: string, body: object, idem?: string) => req('POST', '/api/v1/kiot/ca/chot', key, body, idem);
const sell = (key: string, quay: string, payments: object[]) => req('POST', '/api/v1/kiot/ban-hang', key, { quay, lines: [{ line_key: '1', item_id: ITEM, qty: '1' }], payments });
const so = (key: string, q = '') => req('GET', `/api/v1/kiot/quy?chi_nhanh=${CN}${q}`, key);
const ghi = (key: string, body: object, idem?: string) => req('POST', '/api/v1/kiot/quy/khoan', key, { chi_nhanh: CN, ...body }, idem);
const day = (n: number) => { const d = new Date(Date.parse(new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date())) + n * 86_400_000); return d.toISOString().slice(0, 10); };
const has = (r: { json: () => unknown }, code: string) => JSON.stringify(r.json()).includes(code);

beforeAll(async () => {
  const { migrateInstance } = await import('../src/migrate.js');
  await migrateInstance(() => {});
  const c = new pg.Client({ connectionString: url });
  await c.connect();
  try {
    for (const id of [A, B]) {
      await c.query('INSERT INTO tenants (id, code, name) VALUES ($1, $2, $2) ON CONFLICT (id) DO NOTHING', [id, `qy-test-${id}`]);
      for (const q of [QUAY, QUAY2]) await c.query(`INSERT INTO kiot_quay (tenant_id, code, name, kho, chi_nhanh, created_by) VALUES ($1, $2, 'Quầy', $3, $4, 'test')`, [id, q, KHO, q === QUAY ? CN : '']);
    }
  } finally { await c.end(); }
  const { createKiotServer } = await import('../src/server.js');
  server = await createKiotServer();
  app = server.app;
  const { registerApiKeyResolver, rolePermissions } = await import('@bizcity/platform/core/auth');
  const ql = new Set([...rolePermissions('kiot_quan_ly'), 'kiot:cau-hinh-sua']);
  const who: Record<string, [number, string, Set<string>]> = {
    [K.qlA]: [A, 'kiot_quan_ly', ql], [K.tnA]: [A, 'kiot_thu_ngan', rolePermissions('kiot_thu_ngan') as Set<string>],
    [K.qlB]: [B, 'kiot_quan_ly', ql],
  };
  registerApiKeyResolver({ prefix: 'kiotqy_', async resolve(_r, k) {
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
const pgq = async (q: string, p: unknown[]) => { const c = new pg.Client({ connectionString: url }); await c.connect(); try { return (await c.query(q, p)).rows; } finally { await c.end(); } };

describe('L4-QUY sổ quỹ két', () => {
  let floatRef = '';

  it('chưa mở sổ: số dư 0, tình trạng tốt, mặc định 30 ngày tới hôm nay; thu ngân xem được, không ghi được (403)', async () => {
    const r = await so(K.tnA);
    expect(r.statusCode, r.body).toBe(200);
    expect(r.json().data).toMatchObject({ chi_nhanh: CN, open_date: null, balance: '0', status: { code: 'good' }, from: day(-29), to: day(0), rows: [], entries: [] });
    expect((await ghi(K.tnA, { entry_type: 'other_in', amount: '100000' })).statusCode).toBe(403);
  });

  it('ghi tay: sai bước 1.000 / tương lai / loại lạ ⇒ 400; công ty cấp quỹ 2.000.000 ngày trước; gửi lại cùng khoá ⇒ cùng khoản', async () => {
    for (const [body, code] of [[{ entry_type: 'other_in', amount: '1500500' }, 'AMOUNT_STEP'], [{ entry_type: 'other_in', amount: '1000', entry_date: day(1) }, 'FUTURE_DATE'],
      [{ entry_type: 'luong', amount: '1000' }, 'ENTRY_TYPE_INVALID']] as const) {
      const r = await ghi(K.qlA, body);
      expect(r.statusCode).toBe(400);
      expect(has(r, code)).toBe(true);
    }
    const r = await ghi(K.qlA, { entry_type: 'company_float', amount: '2000000', entry_date: day(-10), note: 'Công ty giao quỹ thối' }, `qy-${RUN}-float`);
    expect(r.statusCode, r.body).toBe(201);
    floatRef = r.json().data.entry_ref;
    expect(r.json().data).toMatchObject({ entry_type: 'company_float', direction: 'in', amount: '2000000', entry_date: day(-10) });
    expect((await ghi(K.qlA, { entry_type: 'company_float', amount: '2000000', entry_date: day(-10), note: 'Công ty giao quỹ thối' }, `qy-${RUN}-float`)).json().data.entry_ref).toBe(floatRef);
    expect((await so(K.tnA)).json().data.balance).toBe('2000000');
  });

  it('bán chưa mở sổ không cộng; mở sổ (quản lý) ⇒ tiền mặt bán ở quầy thuộc chi nhánh tự cộng, quầy khác và QR không', async () => {
    expect((await sell(K.tnA, QUAY, [{ method: 'TM', amount: '100000' }])).statusCode).toBe(201);
    expect((await so(K.tnA)).json().data.balance).toBe('2000000');
    expect((await req('PUT', '/api/v1/kiot/quy/cai-dat', K.tnA, { chi_nhanh: CN, open_date: day(0) })).statusCode).toBe(403);
    const fut = await req('PUT', '/api/v1/kiot/quy/cai-dat', K.qlA, { chi_nhanh: CN, open_date: day(1) });
    expect(fut.statusCode).toBe(400);
    const set = await req('PUT', '/api/v1/kiot/quy/cai-dat', K.qlA, { chi_nhanh: CN, open_date: day(0), alert_amount: '2500000', alert_days: 2 });
    expect(set.statusCode, set.body).toBe(200);
    expect(set.json().data).toEqual({ chi_nhanh: CN, open_date: day(0), alert_amount: '2500000', alert_days: 2 });
    expect((await sell(K.tnA, QUAY, [{ method: 'TM', amount: '40000' }, { method: 'QR', amount: '60000' }])).statusCode).toBe(201);
    expect((await sell(K.tnA, QUAY2, [{ method: 'TM', amount: '100000' }])).statusCode).toBe(201);
    const d = (await so(K.tnA)).json().data;
    expect(d).toMatchObject({ open_date: day(0), balance: '2140000', summary: { cash_sale_today: '140000', cash_sale: '140000', company_float: '2000000' } });
    expect(d.rows[0]).toMatchObject({ date: day(0), opening: '2000000', cash_sale: '140000', closing: '2140000' });
  });

  it('hoàn tiền mặt trừ quỹ; vượt mốc tiền ⇒ too_much; nộp ngân hàng ghi tay vào cột nộp, hết vượt mốc', async () => {
    const no = (await sell(K.tnA, QUAY, [{ method: 'TM', amount: '100000' }])).json().data.sale_no;
    expect((await req('POST', '/api/v1/kiot/tra-hang', K.qlA, { quay: QUAY, sale_no: no, refund_method: 'TM', reason: 'lỗi', lines: [{ line_key: '1', qty: '1' }] })).statusCode).toBe(201);
    let d = (await so(K.tnA)).json().data;
    expect(d).toMatchObject({ balance: '2140000', summary: { cash_sale: '240000', cash_refund: '100000' } });
    expect((await ghi(K.qlA, { entry_type: 'other_in', amount: '500000' })).statusCode).toBe(201);
    expect((await so(K.tnA)).json().data.status.code).toBe('too_much');
    expect((await ghi(K.qlA, { entry_type: 'bank_deposit', amount: '2000000' })).statusCode).toBe(201);
    d = (await so(K.tnA)).json().data;
    expect(d).toMatchObject({ balance: '640000', status: { code: 'good' } });
    expect(d.rows[0]).toMatchObject({ deposit: '2000000', manual_out: '0', manual_in: '500000' });
  });

  it('xoá mềm cần lý do; xoá xong số dư tính lại, xoá lần hai ⇒ 404; CSDL chặn sửa số tiền của khoản đã ghi', async () => {
    expect((await req('POST', '/api/v1/kiot/quy/khoan/xoa', K.qlA, { entry_ref: floatRef, reason: '' })).statusCode).toBe(400);
    expect((await req('POST', '/api/v1/kiot/quy/khoan/xoa', K.tnA, { entry_ref: floatRef, reason: 'ghi nhầm' })).statusCode).toBe(403);
    const x = await req('POST', '/api/v1/kiot/quy/khoan/xoa', K.qlA, { entry_ref: floatRef, reason: 'ghi nhầm ngày' });
    expect(x.statusCode, x.body).toBe(200);
    expect((await so(K.tnA)).json().data.balance).toBe('-1360000');
    expect((await so(K.tnA)).json().data.status.code).toBe('negative');
    expect((await req('POST', '/api/v1/kiot/quy/khoan/xoa', K.qlA, { entry_ref: floatRef, reason: 'lần hai' })).statusCode).toBe(404);
    await expect(pgq('UPDATE kiot_quy_khoan SET amount = 1000 WHERE entry_ref = $1', [floatRef])).rejects.toThrow(/chỉ xoá mềm/);
  });

  it('cửa hàng B không thấy sổ / khoản của A', async () => {
    const d = (await so(K.qlB)).json().data;
    expect(d).toMatchObject({ balance: '0', open_date: null, entries: [] });
    const other = (await so(K.tnA)).json().data.entries[0].entry_ref;
    expect((await req('POST', '/api/v1/kiot/quy/khoan/xoa', K.qlB, { entry_ref: other, reason: 'thử chéo' })).statusCode).toBe(404);
  });
});
