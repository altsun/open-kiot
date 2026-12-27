// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 11:07 AM Johnny Chu - Chu Hoàng Anh] L2-DOC — bốn action đọc của màn bán qua HTTP thật trên PostgreSQL (vai kiot_app, RLS bật): khớp mã vạch / SKU tuyệt đối đứng đầu,
//   giá tìm hàng = giá báo giá, danh sách phân trang ổn định khi có đơn mới chen vào, đọc lại đơn đúng như biên nhận, quầy của người gọi,
//   và cửa quyền: thiếu quyền, cửa hàng khác, chi nhánh khác, không đứng quầy.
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
const K = { qlA: 'kiotd_ql_a_000000000000', tn1: 'kiotd_tn_1_000000000000', tn2: 'kiotd_tn_2_000000000000', no: 'kiotd_no_a_000000000000', qlB: 'kiotd_ql_b_000000000000' };
const KHO = `K${RUN}`, Q1 = `D1${RUN}`, Q2 = `D2${RUN}`, VACH = `893${Date.now()}`;
const BAN = '/api/v1/kiot/ban-hang';
let seq = 0, SUA = '', LOC = '', TRONG = '';
const req = (method: 'GET' | 'POST', path: string, key: string, body?: unknown) =>
  app.inject({ method, url: path, headers: { 'x-api-key': key, ...(method === 'GET' ? {} : { 'idempotency-key': `doc-${RUN}-${++seq}` }) }, ...(body ? { payload: body as object } : {}) });
const get = (path: string, key: string) => req('GET', path, key);
const find = (key: string, q: string, quay = Q1, more = '') => get(`${BAN}/hang?quay=${quay}&q=${encodeURIComponent(q)}${more}`, key);
const sell = async (key: string, quay = Q1, extra: object = {}) => {
  const r = await req('POST', BAN, key, { quay, lines: [{ line_key: '1', item_id: SUA, qty: '1' }], payments: [{ method: 'TM', amount: '430000' }], ...extra });
  expect(r.statusCode, r.body).toBe(201);
  return r.json().data;
};
async function superSql(text: string, v: unknown[] = []) {
  const c = new pg.Client({ connectionString: url });
  await c.connect();
  try { return (await c.query(text, v)).rows; } finally { await c.end(); }
}
async function item(code: string, name: string, tax?: string, gia?: string) {
  const r = await req('POST', '/api/v1/catalog/item', K.qlA, { code, name, uom: 'Lon' });
  expect([200, 201], r.body).toContain(r.statusCode);
  const id = String(r.json().data.item_id ?? r.json().data.id);
  if (tax) expect((await req('POST', '/api/v1/kiot/hang-ban', K.qlA, { item_id: id, tax_code: tax })).statusCode).toBe(200);
  if (gia) expect((await req('POST', '/api/v1/kiot/gia', K.qlA, { item_id: id, unit: 'Lon', kho: '', gia })).statusCode).toBe(200);
  return id;
}

beforeAll(async () => {
  const { migrateInstance } = await import('../src/migrate.js');
  await migrateInstance(() => {});
  for (const id of [A, B]) await superSql('INSERT INTO tenants (id, code, name) VALUES ($1, $2, $2) ON CONFLICT (id) DO NOTHING', [id, `doc-test-${id}`]);
  const { createKiotServer } = await import('../src/server.js');
  server = await createKiotServer();
  app = server.app;
  const { registerApiKeyResolver, rolePermissions } = await import('@bizcity/platform/core/auth');
  const ql = rolePermissions('kiot_quan_ly'), tn = rolePermissions('kiot_thu_ngan');
  const who: Record<string, [number, unknown, string[] | null]> = { [K.qlA]: [A, ql, null], [K.tn1]: [A, tn, ['CN1']], [K.tn2]: [A, tn, ['CN2']], [K.no]: [A, new Set(['catalog:read']), null], [K.qlB]: [B, ql, null] };
  registerApiKeyResolver({ prefix: 'kiotd_', async resolve(_r, k) {
    const w = who[k];
    return w ? ({ tenantId: String(w[0]), actor: `user:${k}`, actorName: k, kind: 'user', role: 'test', permissions: w[1], branchScope: w[2] } as never) : null;
  } });
  await superSql(`INSERT INTO kiot_quay (tenant_id, code, name, kho, chi_nhanh, created_by) VALUES ($1, $2, 'Quầy một', $4, 'CN1', 'test'), ($1, $3, 'Quầy hai', $4, 'CN2', 'test')`, [A, Q1, Q2, KHO]);
  SUA = await item(`SUA${RUN}`, 'Sữa bột 900g', 'R08', '430000');
  LOC = await item(`SUA${RUN}X`, `Aa sữa lốc ${VACH}`, 'R08', '10000');
  TRONG = await item(`TR${RUN}`, 'Hàng 100%_mới');
  expect((await req('POST', `/api/v1/catalog/item/${SUA}/codes`, K.qlA, { kind: 'barcode', code: VACH })).statusCode).toBeLessThan(300);
  expect((await req('POST', `/api/v1/catalog/item/${LOC}/units`, K.qlA, { item_id: LOC, unit: 'Loc', ratio: 6 })).statusCode).toBeLessThan(300);
  expect((await req('POST', '/api/v1/kiot/ton-kho/kiem-ke', K.qlA, { kho: KHO, lines: [{ item_id: SUA, counted: '50' }] })).statusCode).toBe(201);
});

afterAll(async () => { await server?.close(); });

type Hit = { item_id: string; exact: boolean };
describe('kiot.sale.search-items', () => {
  it('quét mã vạch: đúng mặt hàng đứng đầu, có cờ exact, dù mặt hàng khác chứa chuỗi đó trong tên và xếp trước theo tên', async () => {
    const r = await find(K.tn1, VACH);
    expect(r.statusCode, r.body).toBe(200);
    const items = r.json().data.items;
    expect(items.map((i: Hit) => [i.item_id, i.exact])).toEqual([[SUA, true], [LOC, false]]);
    expect(items[0]).toEqual({ item_id: SUA, sku: `SUA${RUN}`, barcodes: [VACH], name: 'Sữa bột 900g', tax_code: 'R08', qty_available: '50', exact: true,
      units: [{ unit: 'Lon', ratio: '1', price_gross: '430000' }] });
  });

  it('SKU tuyệt đối đứng trước SKU chỉ bắt đầu giống; mã vạch thiếu một số không được coi là khớp', async () => {
    expect((await find(K.tn1, `SUA${RUN}`)).json().data.items.map((i: Hit) => [i.item_id, i.exact])).toEqual([[SUA, true], [LOC, false]]);
    expect((await find(K.tn1, VACH.slice(0, -1))).json().data.items.every((i: Hit) => !i.exact)).toBe(true);
  });

  it('giá ĐVT quy đổi ở ô tìm = giá báo giá của máy chủ; hàng chưa khai thuế / giá vẫn hiện với null', async () => {
    const loc = (await find(K.tn1, `SUA${RUN}X`)).json().data.items[0];
    const u = loc.units.find((x: { unit: string }) => x.unit === 'Loc');
    const q = await req('POST', `${BAN}/bao-gia`, K.tn1, { quay: Q1, lines: [{ line_key: '1', item_id: LOC, unit: 'Loc', qty: '1' }] });
    expect(q.statusCode, q.body).toBe(200);
    expect(u.price_gross).toBe(q.json().data.lines[0].unit_price_gross);
    const t = (await find(K.tn1, '100%_')).json().data.items;
    expect(t).toHaveLength(1); // % và _ là chữ người gõ, không phải ký tự đại diện
    expect(t[0]).toMatchObject({ item_id: TRONG, tax_code: null, qty_available: '0', units: [{ unit: 'Lon', price_gross: null }] });
  });

  it('giới hạn số dòng; ngoài khoảng ⇒ 400', async () => {
    expect((await find(K.tn1, 'SUA', Q1, '&limit=1')).json().data.items).toHaveLength(1);
    expect((await find(K.tn1, 'SUA', Q1, '&limit=51')).statusCode).toBe(400);
  });
});

describe('kiot.sale.list / kiot.sale.get', () => {
  it('phân trang ổn định: đơn mới chen vào giữa hai trang không làm lặp hay sót', async () => {
    const ids: string[] = [];
    for (let i = 0; i < 5; i++) ids.unshift((await sell(K.tn1)).sale_id);
    const seen: string[] = [];
    let cursor = '';
    for (let page = 0; page < 5; page++) {
      const r = await get(`${BAN}?quay=${Q1}&limit=2${cursor && `&cursor=${cursor}`}`, K.tn1);
      expect(r.statusCode, r.body).toBe(200);
      seen.push(...r.json().data.items.map((s: { sale_id: string }) => s.sale_id));
      if (page === 0) await sell(K.tn1);
      cursor = r.json().data.next_cursor;
      if (!cursor) break;
    }
    expect(seen).toEqual(ids);
  });

  // [2026-12-27 11:35 AM Johnny Chu - Chu Hoàng Anh] L2-NO — L-85: chèn id sẵn thay cho đẩy sequence (setval nhân 10 mỗi lượt, CSDL thử dùng lại ~15 lượt là tràn bigint)
  it('số thứ tự đơn sang thêm một chữ số (999 → 1000) vẫn xếp mới trước, lật trang không sót', async () => {
    const n = Date.now() % 1e9, ids = [9e11 + n, 1e12 + n]; // chữ "9…" > "1…" nhưng số thì ngược lại
    for (const id of ids) await superSql(`INSERT INTO kiot_sale (id, tenant_id, doc_ref, sale_no, quay_id, business_date, payment_status, before_tax, tax, total, created_by)
      SELECT $1::bigint, $2, 'kiot.sale:' || lpad($1::bigint::text, 26, '0'), 'LT' || $1::bigint, id, '2020-02-02', 'paid', 0, 0, 0, 'test' FROM kiot_quay WHERE tenant_id = $2 AND code = $3`, [id, A, Q1]);
    const p1 = (await get(`${BAN}?quay=${Q1}&from=2020-02-02&to=2020-02-02&limit=1`, K.tn1)).json().data;
    const p2 = (await get(`${BAN}?quay=${Q1}&from=2020-02-02&to=2020-02-02&limit=1&cursor=${p1.next_cursor}`, K.tn1)).json().data;
    expect([...p1.items, ...p2.items].map((s) => s.sale_no)).toEqual([`LT${ids[1]}`, `LT${ids[0]}`]);
  });

  it('tìm theo tên khách, theo quầy, theo ngày; khoảng ngày ngược ⇒ 400 RANGE_INVALID', async () => {
    const s = await sell(K.tn2, Q2, { partner_code: 'KH01', partner_name: 'Chị Hoa' });
    const r = await get(`${BAN}?quay=${Q2}&q=${encodeURIComponent('hoa')}`, K.tn2);
    expect(r.json().data).toMatchObject({ items: [{ sale_id: s.sale_id, sale_no: s.sale_no, business_date: s.business_date, quay: Q2, partner_name: 'Chị Hoa', total: '430000',
      payment_status: 'paid', sale_status: 'confirmed', accounting_status: 'not_configured' }], next_cursor: null });
    expect((await get(`${BAN}?quay=${Q1}&q=hoa`, K.tn1)).json().data.items).toEqual([]);
    expect((await get(`${BAN}?quay=${Q2}&from=2020-01-01&to=2020-01-02`, K.tn2)).json().data.items).toEqual([]);
    const bad = await get(`${BAN}?quay=${Q2}&from=2026-02-02&to=2026-01-01`, K.tn2);
    expect(bad.statusCode).toBe(400);
    expect(bad.body).toContain('RANGE_INVALID');
  });

  it('đọc lại đơn: đúng như biên nhận lúc bán, kèm khách, người bán, chuyển động kho', async () => {
    const s = await sell(K.tn1, Q1, { payments: [{ method: 'TM', amount: '230000', tendered: '250000' }, { method: 'QR', amount: '200000' }], partner_code: 'KH02', partner_name: 'Anh Ba' });
    const r = await get(`${BAN}/${s.sale_id}`, K.tn1);
    expect(r.statusCode, r.body).toBe(200);
    const { partner_code, partner_name, partner_phone, exchange_return_no, created_by, created_by_name, created_at, moves, ...receipt } = r.json().data;
    expect({ ...receipt, exchange_return_no }).toEqual({ ...s, exchange_return_no: null, void_reason: '', debt_collected: '0', debt_remaining: '0', collections: [], payment_edits: [], payments: s.payments.map((p: object) => ({ ...p, collection_id: expect.any(String), origin_id: expect.any(String) })) });
    expect({ partner_code, partner_name, partner_phone, created_by, created_by_name }).toEqual({ partner_code: 'KH02', partner_name: 'Anh Ba', partner_phone: '', created_by: `user:${K.tn1}`, created_by_name: K.tn1 });
    expect(Number.isNaN(Date.parse(created_at))).toBe(false);
    expect(moves).toEqual([{ line_key: '1', item_id: SUA, kho: KHO, qty_base: '-1' }]);
    expect((await get(`${BAN}/kiot.sale:01ARZ3NDEKTSV4RRFFQ69G5FAV`, K.tn1)).statusCode).toBe(404);
  });
});

describe('cửa quyền của action đọc', () => {
  it('không có quyền bán / xem ⇒ 403 cả bốn', async () => {
    const s = await sell(K.tn1);
    for (const p of [`${BAN}/hang?quay=${Q1}&q=a`, `${BAN}?quay=${Q1}`, `${BAN}/${s.sale_id}`, '/api/v1/kiot/quay-cua-toi']) expect((await get(p, K.no)).statusCode, p).toBe(403);
  });

  it('cửa hàng khác: không thấy quầy, đơn, hàng của cửa hàng A', async () => {
    const s = await sell(K.tn1);
    for (const p of [`${BAN}/hang?quay=${Q1}&q=a`, `${BAN}?quay=${Q1}`, `${BAN}/${s.sale_id}`]) expect((await get(p, K.qlB)).statusCode, p).toBe(404);
    expect((await get('/api/v1/kiot/quay-cua-toi', K.qlB)).json().data.items).toEqual([]);
  });

  it('chi nhánh khác: 403 BRANCH_OUT_OF_SCOPE; quầy của tôi chỉ có quầy trong phạm vi', async () => {
    const s = await sell(K.tn1);
    for (const p of [`${BAN}/hang?quay=${Q1}&q=a`, `${BAN}?quay=${Q1}`, `${BAN}/${s.sale_id}`]) {
      const r = await get(p, K.tn2);
      expect(r.statusCode, p).toBe(403);
      expect(r.body).toContain('BRANCH_OUT_OF_SCOPE');
    }
    expect((await get('/api/v1/kiot/quay-cua-toi', K.tn2)).json().data.items).toEqual([{ code: Q2, name: 'Quầy hai', kho: KHO }]);
    expect((await get('/api/v1/kiot/quay-cua-toi', K.qlA)).json().data.items.map((q: { code: string }) => q.code)).toEqual([Q1, Q2]);
  });

  it('quầy lưu trữ rồi: đơn cũ vẫn bị chặn theo chi nhánh', async () => {
    const s = await sell(K.tn2, Q2);
    await superSql('UPDATE kiot_quay SET archived_at = now() WHERE tenant_id = $1 AND code = $2', [A, Q2]);
    try { expect((await get(`${BAN}/${s.sale_id}`, K.tn1)).statusCode).toBe(403); } finally {
      await superSql('UPDATE kiot_quay SET archived_at = NULL WHERE tenant_id = $1 AND code = $2', [A, Q2]);
    }
  });

  it('quầy đã gán người: người ngoài danh sách ⇒ 403 QUAY_NOT_ASSIGNED và không thấy ở quầy của tôi', async () => {
    const s = await sell(K.tn1);
    await superSql(`INSERT INTO kiot_quay_nguoi (tenant_id, quay, nguoi, created_by) VALUES ($1, $2, $3, 'test')`, [A, Q1, `user:${K.tn1}`]);
    for (const p of [`${BAN}/hang?quay=${Q1}&q=a`, `${BAN}?quay=${Q1}`, `${BAN}/${s.sale_id}`]) {
      const r = await get(p, K.qlA);
      expect(r.statusCode, p).toBe(403);
      expect(r.body).toContain('QUAY_NOT_ASSIGNED');
      expect((await get(p, K.tn1)).statusCode, p).toBe(200);
    }
    expect((await get('/api/v1/kiot/quay-cua-toi', K.qlA)).json().data.items.map((q: { code: string }) => q.code)).toEqual([Q2]);
    expect((await get('/api/v1/kiot/quay-cua-toi', K.tn1)).json().data.items.map((q: { code: string }) => q.code)).toEqual([Q1]);
  });
});
