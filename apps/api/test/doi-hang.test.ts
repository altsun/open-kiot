// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 11:40 AM Johnny Chu - Chu Hoàng Anh] L2-DH — đổi hàng qua HTTP thật trên PostgreSQL. Vector tiền: open-ketoan@e387cf7f4:apps/api/test/nt-bh-005-pos-hoan-doi.test.ts:23-24, 165-190
//   (2 hộp 324.000 thuế 8% + 1 gói 215.000 thuế 10%; trả 1 hộp ⇒ 300.000 + 24.000; đổi lấy 2 gói 430.000 = 390.909 + 39.091; thu thêm 106.000).
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import pg from 'pg';

const url = process.env.TEST_DATABASE_URL ?? 'postgres://kiot:kiot-dev@127.0.0.1:55530/kiot_test';
if (!/test/.test(new URL(url).pathname)) throw new Error(`Từ chối chạy test trên CSDL không phải test: ${url}`);
Object.assign(process.env, { DATABASE_URL: url, KIOT_APP_ROLE: 'kiot_app', DB_SET_ROLE: 'kiot_app', BIZCITY_INSTANCE: 'kiot-test' });
process.env.JWT_SECRET ??= 'kiot-test-secret-khong-dung-o-ban-that';

type Server = Awaited<ReturnType<typeof import('../src/server.js').createKiotServer>>;
let server: Server;
let app: Server['app'];
const RUN = Date.now().toString(36).toUpperCase();
const A = 930000 + (Date.now() % 9000) * 2, B = A + 1;
const K = { ad: 'kiotd2_ad_a_000000000000', ql: 'kiotd2_ql_a_000000000000', tn: 'kiotd2_tn_a_000000000000', adB: 'kiotd2_ad_b_000000000000' };
const KHO = `D${RUN}`, Q = `DQ${RUN}`, BAN = '/api/v1/kiot/ban-hang', DOI = '/api/v1/kiot/doi-hang';
let seq = 0, SUA = '', TA = '', CUOI = '';
const req = (method: 'GET' | 'POST' | 'PUT', path: string, key: string, body?: unknown, idem?: string) =>
  app.inject({ method, url: path, headers: { 'x-api-key': key, ...(method === 'GET' ? {} : { 'idempotency-key': idem ?? `dh-${RUN}-${++seq}` }) }, ...(body ? { payload: body as object } : {}) });
const sell = (lines: [string, string][], amount: string, extra: object = {}) => req('POST', BAN, K.tn, { quay: Q, lines: lines.map(([item_id, qty], i) => ({ line_key: String(i + 1), item_id, qty })), payments: [{ method: 'TM', amount }], ...extra });
const doi = (sale_no: string, order: object, key = K.ql, ret: object = {}, idem?: string) => req('POST', DOI, key, { quay: Q, return: { sale_no, lines: [{ line_key: '1', qty: '1' }], reason: 'Khách đổi', ...ret }, order: { payments: [], ...order } }, idem);
const goi = (qty: string) => ({ lines: [{ line_key: 'n1', item_id: TA, qty }] });
async function superSql(text: string, v: unknown[] = []) {
  const c = new pg.Client({ connectionString: url });
  await c.connect();
  try { return (await c.query(text, v)).rows; } finally { await c.end(); }
}
const expectErr = (r: { statusCode: number; body: string }, status: number, code: string) => { expect(r.statusCode, r.body).toBe(status); expect(r.body).toContain(code); };

beforeAll(async () => {
  const { migrateInstance } = await import('../src/migrate.js');
  await migrateInstance(() => {});
  for (const id of [A, B]) await superSql('INSERT INTO tenants (id, code, name) VALUES ($1, $2, $2) ON CONFLICT (id) DO NOTHING', [id, `dh-test-${id}`]);
  const { createKiotServer } = await import('../src/server.js');
  server = await createKiotServer();
  app = server.app;
  const { registerApiKeyResolver, rolePermissions } = await import('@bizcity/platform/core/auth');
  const ql = rolePermissions('kiot_quan_ly'), ad = new Set([...ql, 'kiot:cau-hinh-sua']);
  const who: Record<string, [number, unknown]> = { [K.ad]: [A, ad], [K.ql]: [A, ql], [K.tn]: [A, rolePermissions('kiot_thu_ngan')], [K.adB]: [B, ad] };
  registerApiKeyResolver({ prefix: 'kiotd2_', async resolve(_r, k) {
    const w = who[k];
    return w ? ({ tenantId: String(w[0]), actor: `user:${k}`, actorName: k, kind: 'user', role: 'test', permissions: w[1] } as never) : null;
  } });
  await superSql(`INSERT INTO kiot_quay (tenant_id, code, name, kho, created_by) VALUES ($1, $2, 'Quầy nợ', $3, 'test')`, [A, Q, KHO]);
  const id = (p: string) => `01ARZ3NDEKTSV4RRFF${p}0${A}`;
  await superSql(`INSERT INTO cc_partners (id, tenant_id, code, name, kind, phone, created_by) VALUES ($2, $1, 'KH01', 'Chị Lan', 'customer', '0909 000 001', 'test'),
    ($3, $1, 'NCC1', 'Nhà cung cấp', 'supplier', '0909000002', 'test')`, [A, id('Q'), id('R')]);
  const item = async (code: string, tax: string, gia: string, counted: string) => {
    const r = await req('POST', '/api/v1/catalog/item', K.ad, { code: `${code}${RUN}`, name: code, uom: 'Lon' });
    const item_id = String(r.json().data.item_id ?? r.json().data.id);
    expect((await req('POST', '/api/v1/kiot/hang-ban', K.ad, { item_id, tax_code: tax })).statusCode).toBe(200);
    expect((await req('POST', '/api/v1/kiot/gia', K.ad, { item_id, unit: 'Lon', kho: '', gia })).statusCode).toBe(200);
    expect((await req('POST', '/api/v1/kiot/ton-kho/kiem-ke', K.ad, { kho: KHO, lines: [{ item_id, counted }] })).statusCode).toBe(201);
    return item_id;
  };
  SUA = await item('SUA', 'R08', '324000', '100');
  TA = await item('TA', 'R10', '215000', '100');
  CUOI = await item('CUOI', 'R08', '324000', '1');
  expect((await req('PUT', '/api/v1/kiot/cai-dat/ban-hang', K.ad, { sell_on_credit: true, reason: 'thử đổi có nợ' })).statusCode).toBe(200);
  expect((await req('POST', '/api/v1/kiot/ca/mo', K.tn, { quay: Q, opening_cash: '1000000' })).statusCode).toBe(201);
});

afterAll(async () => { await server?.close(); });

const count = async () => (await superSql(`SELECT (SELECT count(*)::int FROM kiot_sale WHERE tenant_id = $1) AS don, (SELECT count(*)::int FROM kiot_return WHERE tenant_id = $1) AS tra,
  (SELECT count(*)::int FROM kiot_stock_move WHERE tenant_id = $1) AS kho`, [A]))[0];
const saved = async (ref: string) => JSON.stringify((await superSql('SELECT to_jsonb(d) AS t FROM document_versions d WHERE tenant_id = $1 AND doc_ref = $2', [A, ref]))[0].t);
const stock = async (id: string) => Number((await superSql('SELECT qty_base::text AS q FROM kiot_stock_balance WHERE tenant_id = $1 AND item_id = $2 AND kho = $3', [A, id, KHO]))[0].q);

describe('L2-DH kiot.exchange.create', () => {
  let goc = '';
  it('trả 1 hộp 324.000, lấy 2 gói 430.000, thu thêm 106.000: đúng số của Kế toán, két chỉ thêm 106.000', async () => {
    const s = await sell([[SUA, '2'], [TA, '1']], '863000');
    expect(s.statusCode, s.body).toBe(201);
    goc = s.json().data.sale_no;
    const truoc = [await stock(SUA), await stock(TA)];
    const r = await doi(goc, { ...goi('2'), payments: [{ method: 'TM', amount: '106000', tendered: '110000' }] });
    expect(r.statusCode, r.body).toBe(201);
    const { return: tra, sale } = r.json().data;
    expect(tra).toMatchObject({ sale_no: goc, refund_method: 'DOI_TRU', before_tax: '300000', tax: '24000', total: '324000', sale_status: 'partially_returned' });
    expect(sale).toMatchObject({ totals: { before_tax: '390909', tax: '39091', total: '430000' }, offset: '324000', paid_total: '106000', debt: '0', change: '4000', payment_status: 'paid' });
    expect([await stock(SUA), await stock(TA)]).toEqual([truoc[0]! + 1, truoc[1]! - 2]);
    const g = (await req('GET', `${BAN}/${sale.sale_id}`, K.tn)).json().data;
    expect(g).toMatchObject({ offset: '324000', exchange_return_no: tra.return_no, payments: [{ method: 'TM', amount: '106000', tendered: '110000' }] });
    // chứng từ lưu cho bên gửi Kế toán: đơn mới trỏ phiếu trả, phiếu trả không có khoản chi
    expect(await saved(sale.sale_id)).toContain(`"doc_ref": "${tra.return_id}"`.replace(': ', ':'));
    expect(await saved(tra.return_id)).toContain('"payments":[]');
    expect((await req('GET', `/api/v1/kiot/ca?quay=${Q}`, K.tn)).json().data).toMatchObject({ cash_sales: '969000', cash_refunds: '0', return_count: 1, expected_cash: '1969000' });
  });

  it('gửi lại cùng khoá: cùng phiếu trả, cùng đơn, không ghi thêm', async () => {
    const o = { ...goi('2'), payments: [{ method: 'TM', amount: '106000' }] };
    const a = await doi(goc, o, K.ql, {}, `dh-lap-${RUN}`), n = await count();
    const b = await doi(goc, o, K.ql, {}, `dh-lap-${RUN}`);
    expect(a.statusCode, a.body).toBe(201);
    expect(b.json().data).toEqual(a.json().data);
    expect(await count()).toEqual(n);
  });

  it('một bên lỗi thì không ghi gì: đơn mới rẻ hơn, thu lệch phần chênh, chỉ trả QR, trả quá số còn lại, thiếu tồn', async () => {
    const no = (await sell([[SUA, '1']], '324000')).json().data.sale_no, n = await count();
    expectErr(await doi(no, goi('1')), 400, 'EXCHANGE_LOWER');
    expectErr(await doi(no, { ...goi('2'), payments: [{ method: 'TM', amount: '430000' }] }), 400, 'PAYMENT_MISMATCH');
    expectErr(await doi(no, { ...goi('2'), payments: [{ method: 'QR', amount: '106000' }] }), 400, 'EXCHANGE_NO_QR');
    expectErr(await doi(goc, { ...goi('2'), payments: [{ method: 'TM', amount: '106000' }] }), 400, 'RETURN_QTY');
    expectErr(await doi(no, { ...goi('500'), payments: [{ method: 'TM', amount: '107176000' }] }), 409, 'STOCK_INSUFFICIENT');
    expect(await count()).toEqual(n);
  });

  it('khách của đơn mới là khách đơn gốc; khách có SĐT nợ được phần chênh, khách lẻ vô danh thì không', async () => {
    const lan = (await sell([[SUA, '1']], '324000', { partner_name: 'Chị Lan', partner_phone: '0909000001' })).json().data.sale_no;
    expectErr(await doi(lan, { ...goi('2'), partner_code: 'KH01', debt: '106000' }), 400, 'EXCHANGE_CUSTOMER');
    const r = await doi(lan, { ...goi('2'), debt: '106000' });
    expect(r.statusCode, r.body).toBe(201);
    expect(r.json().data.sale).toMatchObject({ offset: '324000', paid_total: '0', debt: '106000', payment_status: 'partially_paid' });
    expect((await req('GET', `${BAN}/${r.json().data.sale.sale_id}`, K.tn)).json().data).toMatchObject({ partner_code: '0909000001', partner_name: 'Chị Lan', partner_phone: '0909000001' });
    const le = (await sell([[SUA, '1']], '324000')).json().data.sale_no;
    expectErr(await doi(le, { ...goi('2'), debt: '106000' }), 400, 'DEBT_NEED_CUSTOMER');
  });

  it('đổi đúng món cuối cùng trong kho: hàng trả về kho trước rồi đơn mới mới trừ', async () => {
    const no = (await sell([[CUOI, '1']], '324000')).json().data.sale_no;
    expect(await stock(CUOI)).toBe(0);
    const r = await doi(no, { lines: [{ line_key: 'n1', item_id: CUOI, qty: '1' }] });
    expect(r.statusCode, r.body).toBe(201);
    expect(await stock(CUOI)).toBe(0);
  });

  it('thu ngân không có quyền trả hàng ⇒ 403; quà / giảm tay ở đơn mới vẫn phải có lý do', async () => {
    const no = (await sell([[SUA, '1']], '324000')).json().data.sale_no;
    expect((await doi(no, goi('2'), K.tn)).statusCode).toBe(403);
    expectErr(await doi(no, { lines: [{ line_key: 'n1', item_id: TA, qty: '2', discount_gross: '1000' }], payments: [{ method: 'TM', amount: '105000' }] }), 400, 'MANUAL_REASON_REQUIRED');
  });

  it('đổi tã lấy sữa cùng lúc với nhiều đơn bán sữa + tã: không khoá chéo, tồn khớp', async () => {
    const nos: string[] = [];
    for (let i = 0; i < 6; i++) nos.push((await sell([[TA, '2']], '430000')).json().data.sale_no);
    const truoc = [await stock(SUA), await stock(TA)];
    // đơn bán khoá SUA rồi TA (thứ tự mã); lần đổi trả TA về trước rồi mới lấy SUA ⇒ thiếu khoá gộp là khoá chéo
    const rs = await Promise.all(nos.flatMap((no) => [
      doi(no, { lines: [{ line_key: 'n1', item_id: SUA, qty: '2' }], payments: [{ method: 'TM', amount: '218000' }] }, K.ql, { lines: [{ line_key: '1', qty: '2' }] }),
      sell([[SUA, '1'], [TA, '1']], '539000'), sell([[SUA, '1'], [TA, '1']], '539000'),
    ]));
    expect(rs.map((r) => r.statusCode), rs.map((r) => r.body).join('\n')).toEqual(Array(18).fill(201));
    expect([await stock(SUA), await stock(TA)]).toEqual([truoc[0]! - 12 - 12, truoc[1]! + 12 - 12]);
  });

  it('phiếu trả thường có mã khoản hoàn; phiếu của đổi hàng thì không; một phiếu trả chỉ đối trừ một đơn', async () => {
    const no = (await sell([[SUA, '1']], '324000')).json().data.sale_no;
    const t = await req('POST', '/api/v1/kiot/tra-hang', K.ql, { quay: Q, sale_no: no, lines: [{ line_key: '1', qty: '1' }], reason: 'Trả', refund_method: 'TM' });
    const ref = t.json().data.return_id as string, ma = `kiot:${ref.split(':')[1]}:1`;
    expect((await superSql('SELECT collection_id FROM kiot_return WHERE tenant_id = $1 AND doc_ref = $2', [A, ref]))[0].collection_id).toBe(ma);
    expect(await saved(ref)).toContain(ma);
    expect((await superSql("SELECT count(*)::int AS n FROM kiot_return WHERE tenant_id = $1 AND refund_method = 'DOI_TRU' AND collection_id IS NOT NULL", [A]))[0].n).toBe(0);
    await expect(superSql(`UPDATE kiot_sale SET exchange_return_id = (SELECT max(exchange_return_id) FROM kiot_sale WHERE tenant_id = $1) WHERE tenant_id = $1 AND sale_no = $2`, [A, no])).rejects.toThrow(/kiot_sale_phieu_doi/);
    await expect(superSql('UPDATE kiot_sale SET offset_total = 1 WHERE tenant_id = $1 AND sale_no = $2', [A, no])).rejects.toThrow(/kiot_sale_thu_no|kiot_sale_doi_tru/);
  });
});
