// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 11:41 PM Johnny Chu - Chu Hoàng Anh] L2-Z24 — quà của hàng dưới 24 tháng tách sang bill Z lúc chốt đơn: bán, báo giá, trả, đổi, nhiều lô. API thật trên PostgreSQL thử.
import { Kysely, PostgresDialect } from 'kysely';
import pg from 'pg';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { day, khung, pgq } from './quy-khung.js';
import { loadDocument } from '../src/ke-toan/nap-chung-tu.js';

const A = 1_480_000 + (Date.now() % 9000);
let k: Awaited<ReturnType<typeof khung>>;
let Q = '', KHO = '', SUA = '', AO = '', QUA = '', n = 0;
type Row = Record<string, any>;
const bat: Row[] = [];
const dong = (item: string, key: string, qty = '1', them: object = {}) => ({ line_key: key, item_id: item, qty, ...them });
const khai = (add: string[], remove: string[] = []) => k.ok(k.goi('ql', 'PUT', '/kiot/cai-dat/hang-duoi-24', { add, remove }));
const ct = async (kind: string, rules: Row[], options: Row = {}, them: Row = {}): Promise<Row> => { const c = await k.ok(k.goi('ql', 'POST', '/kiot/khuyen-mai', { code: `Y${++n}`, name: `CT ${n}`, kind, active: true, rules, options, ...them })); bat.push(c); return c; };
const muaTang = (mua: string, tang: string, them: Row = {}) => ct('buy_get', [{ type: 'buy_get', buy: [{ item_id: mua, qty: '1' }], gifts: [{ item_id: tang, qty: 1 }] }], {}, them);
const gia = (lines: object[], promo: Row = {}): Promise<Row> => k.ok(k.goi('ql', 'POST', '/kiot/ban-hang/bao-gia', { quay: Q, lines, promo }));
const chon = (g: Row) => ({ selected: g.promo.rows.map((r: Row) => r.key), auto_select: false });
const chot = async (lines: object[]) => { const g = await gia(lines); return gia(lines, chon(g)); };
const goiBan = (lines: object[], g: Row, them: Row = {}) => k.goi('ql', 'POST', '/kiot/ban-hang', { quay: Q, lines, promo: chon(g), payments: Number(g.totals.total) ? [{ method: 'TM', amount: g.totals.total }] : [], ...them });
const ban = async (lines: object[]): Promise<Row> => k.ok(goiBan(lines, await chot(lines)));
const co = (s: Row) => s.lines.map((l: Row) => [l.line_key, l.send_tax, l.bill_z]);
const ton = async (item: string) => Number((await pgq('SELECT qty_base::float8 AS q FROM kiot_stock_balance WHERE tenant_id = $1 AND item_id = $2 AND kho = $3', [A, item, KHO]))[0]!.q);
const cai = (path: string, body: object) => k.ok(k.goi('ql', 'PUT', `/kiot/cai-dat/${path}`, body));
let sSUA = '', sAO = '', sQUA = '';

beforeAll(async () => {
  k = await khung('kiotz24', { ql: { tenant: A, role: 'kiot_quan_ly', them: ['kiot:cau-hinh-sua'] }, tn: { tenant: A, role: 'kiot_thu_ngan' } });
  Q = `YQ${k.RUN}`; KHO = `YK${k.RUN}`; [sSUA, sAO, sQUA] = [`YS${k.RUN}`, `YA${k.RUN}`, `YG${k.RUN}`];
  await k.quay(A, Q, KHO, 'CN1');
  [SUA, AO, QUA] = [await k.hang('ql', sSUA, KHO, '500'), await k.hang('ql', sAO, KHO, '500'), await k.hang('ql', sQUA, KHO, '500')];
  await khai([sSUA]);
});
afterEach(async () => { for (const c of bat.splice(0)) await k.ok(k.goi('ql', 'POST', `/kiot/khuyen-mai/${c.id}/luu-tru`, {})); });
afterAll(() => k?.dong());

describe('L2-Z24 chốt đơn', () => {
  it('hàng dưới 24 tháng tặng chính nó: chỉ dòng quà sang bill Z, dòng bán cùng mã ở bill chính; tiền, tồn, công nợ như đơn không tách', async () => {
    await muaTang(SUA, SUA);
    const lines = [dong(SUA, '1', '2')], t0 = await ton(SUA), g = await chot(lines);
    expect([co(g), g.totals.total]).toEqual([[['1', true, false], ['KM-1', false, true]], '200000']); // báo giá đã thấy
    const s = await k.ok(goiBan(lines, g));
    expect([co(s), s.z_code, s.totals, s.debt]).toEqual([co(g), `${s.sale_no}Z`, g.totals, '0']);
    expect(t0 - await ton(SUA)).toBe(4);
    const d = await k.ok(k.goi('tn', 'GET', `/kiot/ban-hang/${s.sale_id}`));
    expect([co(d), d.z_code]).toEqual([co(s), s.z_code]);
    await khai([], [sSUA]);
    const thuong = await ban(lines);
    await khai([sSUA]);
    expect([co(thuong), thuong.z_code, thuong.totals]).toEqual([[['1', true, false], ['KM-1', true, false]], '', s.totals]);
  });

  it('xét hàng mua chứ không xét mã quà: quà của hàng thường trong đơn có sữa, và quà là sữa của hàng thường, đều ở bill chính', async () => {
    await muaTang(AO, QUA);
    expect(co(await ban([dong(AO, '1'), dong(SUA, '2')]))).toEqual([['1', true, false], ['2', true, false], ['KM-1', true, false]]);
    await k.ok(k.goi('ql', 'POST', `/kiot/khuyen-mai/${bat.pop()!.id}/luu-tru`, {}));
    await muaTang(AO, SUA);
    expect(co(await ban([dong(AO, '1')]))).toEqual([['1', true, false], ['KM-1', true, false]]);
  });

  it('quà theo tổng đơn và quà tay ở lại bill chính dù đơn có sữa', async () => {
    await ct('order_gift', [{ type: 'order_gift', gifts: [{ item_id: QUA, qty: 1 }] }], { min_order_total: '100000' });
    const s = await ban([dong(SUA, '1'), dong(QUA, 'T', '1', { is_gift: true, manual_reason: 'Khách quen' })]);
    expect([s.lines.length, s.lines.every((l: Row) => l.send_tax && !l.bill_z), s.z_code]).toEqual([3, true, '']);
  });

  it('quà lấy từ nhiều lô: một dòng quà sang bill Z, sổ lô vẫn ghi đủ từng lô', async () => {
    await k.ok(k.goi('ql', 'POST', '/kiot/ton-kho/kiem-ke', { kho: KHO, lines: [{ item_id: QUA, counted: '9', lots: [{ lot_no: 'CAN', exp_date: day(20), qty: '2' }, { lot_no: 'XA', exp_date: day(300), qty: '7' }] }] }));
    await muaTang(SUA, QUA);
    const s = await ban([dong(SUA, '1', '3')]);
    expect(co(s)).toEqual([['1', true, false], ['KM-1', false, true]]);
    const lo = await pgq(`SELECT l.lot_no AS lo, (-x.qty_base)::int AS q FROM kiot_lot_move x JOIN kiot_stock_move m ON m.id = x.move_id JOIN kiot_lot l ON l.id = x.lot_id WHERE x.tenant_id = $1 AND x.doc_ref = $2 AND m.source_line_key = 'KM-1' ORDER BY 1`, [A, s.sale_id]);
    expect(lo).toEqual([{ lo: 'CAN', q: 2 }, { lo: 'XA', q: 1 }]);
  });

  it('mã quà vẫn là mã gửi thuế: vẫn báo thu ngân, cửa hàng bật chặn thì vẫn chặn', async () => {
    await muaTang(SUA, QUA);
    const lines = [dong(SUA, '1')], bao = [{ sku: sQUA, name: `Hàng ${sQUA}`, qty: '1' }], g = await chot(lines);
    expect([g.gift_tax_warnings, (await k.ok(goiBan(lines, g))).gift_tax_warnings]).toEqual([bao, bao]);
    await cai('ban-hang', { gift_tax_block: true, reason: 'thử quà gửi thuế' });
    const r = await goiBan(lines, g);
    await cai('ban-hang', { gift_tax_block: false, reason: 'thử xong' });
    expect([r.statusCode, r.json().error?.details?.code]).toEqual([400, 'GIFT_TAX_SKU']);
  });

  it('đơn toàn 0đ thì không tách, vẫn chốt được như trước', async () => {
    const datGia = (gia: string) => pgq('UPDATE kiot_gia SET gia = $3 WHERE tenant_id = $1 AND item_id = $2', [A, SUA, gia]);
    await muaTang(SUA, QUA);
    await cai('don-toi-thieu', { min_total: 0 }); await datGia('0');
    const lines = [dong(SUA, '1')], g = await chot(lines), r = await goiBan(lines, g);
    await cai('don-toi-thieu', { min_total: 1000 }); await datGia('100000');
    const s = await k.ok(Promise.resolve(r));
    expect([s.totals.total, co(s)]).toEqual(['0', [['1', true, false], ['KM-1', true, false]]]);
  });
});

describe('L2-Z24 sau khi tách', () => {
  it('trả hàng vẫn đòi đúng quà, hoàn tiền hàng mua, quà về kho', async () => {
    await muaTang(SUA, QUA);
    const s = await ban([dong(SUA, '1', '2')]), t0 = await ton(QUA);
    const tra = (...ls: [string, string][]) => k.goi('ql', 'POST', '/kiot/tra-hang', { quay: Q, sale_no: s.sale_no, reason: 'Khách đổi ý', lines: ls.map(([line_key, qty]) => ({ line_key, qty })) });
    expect((await tra(['1', '1'])).json().error?.details?.code).toBe('RETURN_GIFT_REQUIRED');
    expect((await k.ok(tra(['1', '1'], ['KM-1', '1']))).total).toBe('100000');
    expect(await ton(QUA) - t0).toBe(1);
  });

  it('đơn mới của đổi hàng cũng tách', async () => {
    const cu = await k.ok(k.goi('ql', 'POST', '/kiot/ban-hang', { quay: Q, lines: [dong(AO, '1')], payments: [{ method: 'TM', amount: '100000' }] }));
    await muaTang(SUA, QUA);
    const lines = [dong(SUA, '1')], g = await chot(lines);
    const x = await k.ok(k.goi('ql', 'POST', '/kiot/doi-hang', { quay: Q, return: { sale_no: cu.sale_no, lines: [{ line_key: '1', qty: '1' }], reason: 'Đổi' }, order: { lines, promo: chon(g), payments: [] } }));
    const moi = (await pgq(`SELECT doc_ref FROM kiot_sale WHERE tenant_id = $1 ORDER BY id DESC LIMIT 1`, [A]))[0]!.doc_ref;
    expect([Boolean(x), co(await k.ok(k.goi('ql', 'GET', `/kiot/ban-hang/${moi}`)))]).toEqual([true, [['1', true, false], ['KM-1', false, true]]]);
  });

  it('hoá đơn: dòng quà khoá ngoài hoá đơn, kể cả khi mã sữa bị bỏ khỏi danh sách sau đó', async () => {
    await cai('hoa-don', { issuer: 'kiot', reason: 'thử hoá đơn' });
    await muaTang(SUA, QUA);
    const s = await ban([dong(SUA, '1')]);
    await khai([], [sSUA]);
    const x = await k.ok(k.goi('tn', 'GET', `/kiot/hoa-don/don/${s.sale_id}`));
    await khai([sSUA]);
    expect(x.lines.map((l: Row) => [l.sku, l.send, l.lock])).toEqual([[sSUA, true, 'paid'], [sQUA, false, 'z']]);
  });

  it('Kế toán phát hành: chứng từ gửi đi nêu dòng quà là dòng không lên hoá đơn, tiền không đổi', async () => {
    await muaTang(SUA, QUA);
    const s = await ban([dong(SUA, '1')]), db = new Kysely<any>({ dialect: new PostgresDialect({ pool: new pg.Pool({ connectionString: process.env.TEST_DATABASE_URL!, max: 1 }) }) });
    const d = await db.transaction().execute((tx) => loadDocument(tx, String(A), { docRef: s.sale_id, docType: 'sale', version: 1, sourceVersion: 1 })).finally(() => db.destroy()) as Row;
    expect(JSON.parse(JSON.stringify(d))).toMatchObject({ doc: { extra: { zLines: ['KM-1'] }, totals: { total: 100000 } } });
  });
});
