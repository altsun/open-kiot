// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 10:39 AM Johnny Chu - Chu Hoàng Anh] POS-TR — trả hàng tại quầy, HTTP thật trên PostgreSQL (OpenPOS hộp Hoàn hàng, máy chủ open-ketoan pos returns):
//   dòng còn trả được, trả từng phần luật A + tách thuế, lần nốt khớp đúng tiền dòng, hàng về kho, trạng thái đơn, chống trả vượt, lý do bắt buộc,
//   gửi lại cùng khoá ⇒ cùng phiếu, quá hạn cần quyền duyệt + ghi chú, đơn huỷ không trả, tiền hoàn vào số liệu ca, cửa hàng khác, danh sách.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import pg from 'pg';
import { testDbUrl } from '../../../tests/csdl-test.js';

const url = testDbUrl();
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
const K = { qlA: 'kiottr_ql_a_000000000000', tnA: 'kiottr_tn_a_000000000000', lapA: 'kiottr_lap_a_00000000000', qlB: 'kiottr_ql_b_000000000000' };
const KHO = `T${RUN}`.slice(0, 20), QUAY = `TA${RUN}`.slice(0, 20), QUAY2 = `TB${RUN}`.slice(0, 20);
let seq = 0;
let ITEM = '';
const req = (method: 'GET' | 'POST' | 'PUT', path: string, key: string, body?: unknown, idem?: string) =>
  app.inject({ method, url: path, headers: { 'x-api-key': key, ...(method === 'GET' ? {} : { 'idempotency-key': idem ?? `tr-${RUN}-${++seq}` }) }, ...(body ? { payload: body as object } : {}) });
const open = (key: string, quay: string, cash: string, idem?: string) => req('POST', '/api/v1/kiot/ca/mo', key, { quay, opening_cash: cash }, idem);
const current = (key: string, quay: string) => req('GET', `/api/v1/kiot/ca?quay=${quay}`, key);
const close = (key: string, body: object, idem?: string) => req('POST', '/api/v1/kiot/ca/chot', key, body, idem);
const sell = (key: string, quay: string, qty: string, payments: object[]) => req('POST', '/api/v1/kiot/ban-hang', key, { quay, lines: [{ line_key: '1', item_id: ITEM, qty }], payments });
const ret = (key: string, body: object, idem?: string) => req('POST', '/api/v1/kiot/tra-hang', key, { quay: QUAY, refund_method: 'TM', reason: 'Khách đổi ý', ...body }, idem);
const prep = (key: string, saleNo: string) => req('GET', `/api/v1/kiot/tra-hang/chuan-bi?sale_no=${saleNo}`, key);
const has = (r: { json: () => unknown }, code: string) => JSON.stringify(r.json()).includes(code);

beforeAll(async () => {
  const { migrateInstance } = await import('../src/migrate.js');
  await migrateInstance(() => {});
  const c = new pg.Client({ connectionString: url });
  await c.connect();
  try {
    for (const id of [A, B]) {
      await c.query('INSERT INTO tenants (id, code, name) VALUES ($1, $2, $2) ON CONFLICT (id) DO NOTHING', [id, `tr-test-${id}`]);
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
    [K.lapA]: [A, 'tra', new Set(['kiot:ban-hang-xem', 'kiot:ban-hang-lap', 'kiot:tra-hang-lap'])], [K.qlB]: [B, 'kiot_quan_ly', ql],
  };
  registerApiKeyResolver({ prefix: 'kiottr_', async resolve(_r, k) {
    const w = who[k];
    return w ? ({ tenantId: String(w[0]), actor: `user:${k}`, actorName: w[1], kind: 'user', role: w[1], permissions: w[2] } as never) : null;
  } });
  const r = await req('POST', '/api/v1/catalog/item', K.qlA, { code: `NUOC${RUN}`, name: 'Nước suối', uom: 'Chai' });
  ITEM = String(r.json().data.item_id ?? r.json().data.id);
  expect((await req('POST', '/api/v1/kiot/hang-ban', K.qlA, { item_id: ITEM, tax_code: 'R08' })).statusCode).toBe(200);
  expect((await req('POST', '/api/v1/kiot/gia', K.qlA, { item_id: ITEM, unit: 'Chai', kho: '', gia: '108000' })).statusCode).toBe(200);
  expect((await req('POST', '/api/v1/kiot/ton-kho/kiem-ke', K.qlA, { kho: KHO, lines: [{ item_id: ITEM, counted: '50' }] })).statusCode).toBe(201);
});

afterAll(async () => { await server?.close(); });

const pgq = async (q: string, p: unknown[]) => { const c = new pg.Client({ connectionString: url }); await c.connect(); try { return (await c.query(q, p)).rows; } finally { await c.end(); } };
const stockOf = async () => (await pgq('SELECT qty_base::text AS q FROM kiot_stock_balance WHERE tenant_id = $1 AND item_id = $2 AND kho = $3', [A, ITEM, KHO]))[0]?.q;

describe('POS-TR trả hàng tại quầy', () => {
  let saleNo = '';

  it('bán 3 chai 108.000 (8%); dòng còn trả được 3, hạn trả 3 ngày lịch, chưa quá hạn', async () => {
    const s = await sell(K.tnA, QUAY, '3', [{ method: 'TM', amount: '324000' }]);
    expect(s.statusCode, s.body).toBe(201);
    saleNo = s.json().data.sale_no;
    const p = await prep(K.tnA, saleNo);
    expect(p.statusCode, p.body).toBe(200);
    expect(p.json().data).toMatchObject({ sale_id: expect.stringMatching(/^kiot\.sale:/), sale_no: saleNo, days: 3, late: false, sale_status: 'confirmed' });
    expect(p.json().data.lines).toEqual([expect.objectContaining({ line_key: '1', sold_qty: '3', returned_qty: '0', returnable_qty: '3', line_total: '324000' })]);
  });

  it('thu ngân không có quyền trả hàng ⇒ 403', async () => {
    expect((await ret(K.tnA, { sale_no: saleNo, lines: [{ line_key: '1', qty: '1' }] })).statusCode).toBe(403);
  });

  it('trả 1: hoàn 108.000 = 100.000 + 8.000; hàng về kho; đơn trả một phần; gửi lại cùng khoá ⇒ cùng phiếu', async () => {
    const before = Number(await stockOf());
    const r = await ret(K.lapA, { sale_no: saleNo, lines: [{ line_key: '1', qty: '1' }] }, `tr-${RUN}-mot`);
    expect(r.statusCode, r.body).toBe(201);
    const d = r.json().data;
    expect(d).toMatchObject({ total: '108000', before_tax: '100000', tax: '8000', late: false, sale_status: 'partially_returned', refund_method: 'TM' });
    expect(Number(await stockOf())).toBe(before + 1);
    expect((await ret(K.lapA, { sale_no: saleNo, lines: [{ line_key: '1', qty: '1' }] }, `tr-${RUN}-mot`)).json().data.return_no).toBe(d.return_no);
    const id = (await pgq('SELECT doc_ref FROM kiot_sale WHERE tenant_id = $1 AND sale_no = $2', [A, saleNo]))[0]!.doc_ref; // xem đơn thấy đúng số đã hoàn, gửi lại không cộng thêm
    expect((await req('GET', `/api/v1/kiot/ban-hang/${id}`, K.lapA)).json().data.returned_total).toBe('108000');
    expect(Number(await stockOf())).toBe(before + 1);
  });

  it('trả vượt số còn (2) ⇒ 400 RETURN_QTY; thiếu lý do ⇒ 400 RETURN_REASON; không ghi gì', async () => {
    const over = await ret(K.lapA, { sale_no: saleNo, lines: [{ line_key: '1', qty: '3' }] });
    expect(over.statusCode).toBe(400);
    expect(has(over, 'RETURN_QTY')).toBe(true);
    const noReason = await ret(K.lapA, { sale_no: saleNo, reason: '  ', lines: [{ line_key: '1', qty: '1' }] });
    expect(noReason.statusCode).toBe(400);
    expect(has(noReason, 'RETURN_REASON')).toBe(true);
    expect((await prep(K.tnA, saleNo)).json().data.lines[0].returnable_qty).toBe('2');
  });

  it('hai người trả nốt cùng lúc: một phiếu thành, phiếu kia trả vượt ⇒ 400; tổng hoàn = đúng tiền dòng, đơn đã trả hết', async () => {
    const rs = await Promise.all([ret(K.lapA, { sale_no: saleNo, lines: [{ line_key: '1', qty: '2' }] }), ret(K.qlA, { sale_no: saleNo, lines: [{ line_key: '1', qty: '2' }] })]);
    expect(rs.map((r) => r.statusCode).sort()).toEqual([201, 400]);
    const ok = rs.find((r) => r.statusCode === 201)!.json().data;
    expect(ok).toMatchObject({ total: '216000', before_tax: '200000', tax: '16000', sale_status: 'returned' });
    const sum = await pgq('SELECT sum(r.total)::text AS t, sum(r.before_tax)::text AS n FROM kiot_return r JOIN kiot_sale s ON s.id = r.sale_id WHERE s.tenant_id = $1 AND s.sale_no = $2', [A, saleNo]);
    expect(sum[0]).toEqual({ t: '324000.00', n: '300000.00' });
  });

  it('dòng lẻ tiền: bán 3 chai giảm 1đ (323.999) trả 1 + 1 + 1 ⇒ 108.000 · 108.000 · 107.999, cộng lại đúng tiền dòng', async () => {
    const s = await req('POST', '/api/v1/kiot/ban-hang', K.qlA, { quay: QUAY, lines: [{ line_key: '1', item_id: ITEM, qty: '3', discount_gross: '1', manual_reason: 'Bớt lẻ' }], payments: [{ method: 'TM', amount: '323999' }] });
    expect(s.statusCode, s.body).toBe(201);
    const no = s.json().data.sale_no;
    const got: string[] = [];
    for (let i = 0; i < 3; i++) got.push((await ret(K.lapA, { sale_no: no, lines: [{ line_key: '1', qty: '1' }] })).json().data.total);
    expect(got).toEqual(['108000', '108000', '107999']);
  });

  // [2026-12-28 12:57 AM Johnny Chu - Chu Hoàng Anh] L3-TRA-QL — người có quyền duyệt cũng phải qua yêu cầu do người khác duyệt (retail.return-approval R01), không còn ghi chú duyệt tại chỗ
  it('quá hạn: chưa có yêu cầu được duyệt thì ai cũng 400 RETURN_EXPIRED; người khác duyệt rồi mới 201, phiếu ghi người duyệt và ghi chú', async () => {
    const s = (await sell(K.tnA, QUAY, '1', [{ method: 'TM', amount: '108000' }])).json().data, lines = [{ line_key: '1', qty: '1' }];
    await pgq("UPDATE kiot_sale SET business_date = business_date - 10 WHERE tenant_id = $1 AND sale_no = $2", [A, s.sale_no]);
    expect((await prep(K.tnA, s.sale_no)).json().data.late).toBe(true);
    for (const key of [K.lapA, K.qlA]) {
      const no = await ret(key, { sale_no: s.sale_no, lines });
      expect([no.statusCode, no.json().error.details.code]).toEqual([400, 'RETURN_EXPIRED']);
    }
    const y = await req('POST', '/api/v1/kiot/tra-hang/yeu-cau', K.lapA, { quay: QUAY, sale_no: s.sale_no, reason: 'Khách đổi ý', lines });
    expect(y.statusCode, y.body).toBeLessThan(300);
    const id = y.json().data.request_id as string;
    expect((await req('POST', `/api/v1/kiot/tra-hang/yeu-cau/${id}/quyet-dinh`, K.qlA, { approve: true, note: 'Hàng lỗi nhà sản xuất' })).statusCode).toBeLessThan(300);
    const ok = await ret(K.lapA, { sale_no: s.sale_no, approval_id: id, lines });
    expect(ok.statusCode, ok.body).toBe(201);
    expect(ok.json().data.late).toBe(true);
    const row = await pgq('SELECT approved_by, approval_note FROM kiot_return WHERE tenant_id = $1 AND return_no = $2', [A, ok.json().data.return_no]);
    expect(row[0]).toEqual({ approved_by: `user:${K.qlA}`, approval_note: 'Hàng lỗi nhà sản xuất' });
  });

  it('đơn đã huỷ ⇒ 409 SALE_NOT_RETURNABLE; cửa hàng B không thấy đơn của A (404)', async () => {
    const s = (await sell(K.tnA, QUAY, '1', [{ method: 'TM', amount: '108000' }])).json().data;
    expect((await prep(K.qlB, s.sale_no)).statusCode).toBe(404);
    await pgq("UPDATE kiot_sale SET sale_status = 'voided' WHERE tenant_id = $1 AND sale_no = $2", [A, s.sale_no]);
    const v = await ret(K.qlA, { sale_no: s.sale_no, lines: [{ line_key: '1', qty: '1' }] });
    expect(v.statusCode).toBe(409);
    expect(has(v, 'SALE_NOT_RETURNABLE')).toBe(true);
  });

  it('trong ca: tiền mặt hoàn trừ vào két phải có, chuyển khoản không; số phiếu trả hiện ở số liệu ca', async () => {
    const o = await req('POST', '/api/v1/kiot/ca/mo', K.tnA, { quay: QUAY2, opening_cash: '500000' });
    expect(o.statusCode, o.body).toBe(201);
    const s = (await sell(K.tnA, QUAY2, '2', [{ method: 'TM', amount: '216000' }])).json().data;
    expect((await req('POST', '/api/v1/kiot/tra-hang', K.lapA, { quay: QUAY2, sale_no: s.sale_no, refund_method: 'TM', reason: 'lỗi', lines: [{ line_key: '1', qty: '1' }] })).statusCode).toBe(201);
    expect((await req('POST', '/api/v1/kiot/tra-hang', K.lapA, { quay: QUAY2, sale_no: s.sale_no, refund_method: 'CK', reason: 'lỗi', lines: [{ line_key: '1', qty: '1' }] })).statusCode).toBe(201);
    const d = (await req('GET', `/api/v1/kiot/ca?quay=${QUAY2}`, K.tnA)).json().data;
    expect(d).toMatchObject({ cash_sales: '216000', return_count: 2, cash_refunds: '108000', expected_cash: '608000' });
  });

  it('danh sách phiếu trả hôm nay có đủ phiếu đã lập, tổng tiền cộng đúng', async () => {
    const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date());
    const l = await req('GET', `/api/v1/kiot/tra-hang?from=${day}&to=${day}`, K.tnA);
    expect(l.statusCode, l.body).toBe(200);
    const items = l.json().data.items as { total: string; sale_no: string }[];
    expect(items.length).toBe(8);
    expect(l.json().data.total).toBe(String(items.reduce((a, x) => a + Number(x.total), 0)));
    expect((await req('GET', `/api/v1/kiot/tra-hang?from=${day}&to=${day}`, K.qlB)).json().data.items).toEqual([]);
  });
});
