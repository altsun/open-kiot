// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 06:22 PM Johnny Chu - Chu Hoàng Anh] L2-KM5 — khuyến mại theo lô / hạn dùng, theo kênh bán, bắt buộc thông tin khách, qua API thật trên PostgreSQL thử.
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { day, khung, pgq } from './quy-khung.js';

const A = 1_210_000 + (Date.now() % 9000);
let k: Awaited<ReturnType<typeof khung>>;
let Q = '', KHO = '', AO = '', QUA = '';
type Row = Record<string, any>;
let n = 0;
const luuThu = (kind: string, rules: Row[], o: Row = {}) => k.goi('ql', 'POST', '/kiot/khuyen-mai', { code: `L${++n}`, name: `CT ${n}`, kind, active: true, rules, ...o });
const luu = (kind: string, rules: Row[], o: Row = {}): Promise<Row> => k.ok(luuThu(kind, rules, o));
const tat = (c: Row) => k.ok(k.goi('ql', 'POST', `/kiot/khuyen-mai/${c.id}/luu-tru`, {}));
const than = (qty: string, o: Row = {}): Row => ({ quay: Q, lines: [{ line_key: '1', item_id: AO, qty }], promo: {}, ...o });
const gia = (qty: string, o: Row = {}): Promise<Row> => k.ok(k.goi('tn', 'POST', '/kiot/ban-hang/bao-gia', than(qty, o)));
const ban = (g: Row, qty: string, o: Row = {}) => k.goi('ql', 'POST', '/kiot/ban-hang', than(qty, { promo: { selected: g.promo.selected, fingerprint: g.promo.fingerprint }, payments: [{ method: 'TM', amount: g.totals.total }], ...o }));
const ma = (r: { statusCode: number; body: string }) => [r.statusCode, JSON.parse(r.body).error?.details?.code ?? r.body];
/** Đếm tồn theo lô: tổng 10, lô cận hạn 2, lô xa hạn 5, còn lại 3 không lô. */
const demLo = () => k.ok(k.goi('ql', 'POST', '/kiot/ton-kho/kiem-ke', { kho: KHO, lines: [{ item_id: AO, counted: '10', lots: [{ lot_no: 'CAN', exp_date: day(20), qty: '2' }, { lot_no: 'XA', exp_date: day(300), qty: '5' }] }] }));

beforeAll(async () => {
  k = await khung('kiotkml', { ql: { tenant: A, role: 'kiot_quan_ly', them: ['kiot:cau-hinh-sua'] }, tn: { tenant: A, role: 'kiot_thu_ngan' } });
  Q = `LQ${k.RUN}`; KHO = `LK${k.RUN}`;
  await k.quay(A, Q, KHO, 'CN1');
  AO = await k.hang('ql', `AO${k.RUN}`, KHO, '10');
  QUA = await k.hang('ql', `QU${k.RUN}`, KHO, '50');
  await demLo();
});
afterAll(() => k?.dong());

describe('L2-KM5 khuyến mại theo lô', () => {
  it('khai lô sai thì không lưu: không tiêu chí, tháng sai, một mặt hàng hai điều kiện lô', async () => {
    const pct = (lots?: Row) => ({ type: 'percent', item_id: AO, pct: '10', ...(lots ? { lots } : {}) });
    expect([(await luuThu('percent', [pct({})])).statusCode, (await luuThu('percent', [pct({ exp_month: '2027-13' })])).statusCode]).toEqual([400, 400]);
    expect(ma(await luuThu('percent', [pct({ exp_within_days: 30 }), pct()]))).toEqual([400, 'RULE_KIND']);
  });

  it('giảm hàng cận hạn: chỉ phần kho sẽ xuất từ lô cận hạn được giảm; bán xong kho trừ đúng lô, lần sau hết lô thì hết giảm; trả hàng rồi bán lại vẫn đúng', async () => {
    const c = await luu('percent', [{ type: 'percent', item_id: AO, pct: '20', lots: { exp_within_days: 30 } }]), g = await gia('3');
    expect([g.totals.total, g.lines[0].discount_gross]).toEqual(['260000', '40000']);
    const s = await k.ok(ban(g, '3'));
    expect(await pgq("SELECT l.lot_no, (-x.qty_base)::int AS q FROM kiot_lot_move x JOIN kiot_lot l ON l.id = x.lot_id WHERE x.tenant_id = $1 AND x.doc_ref = $2 ORDER BY x.id", [A, s.sale_id])).toEqual([{ lot_no: 'CAN', q: 2 }, { lot_no: 'XA', q: 1 }]);
    expect(await pgq('SELECT qty_base::int AS q, discount::int AS d FROM kiot_sale_khuyen_mai WHERE tenant_id = $1 AND program_id = $2', [A, c.id])).toEqual([{ q: 2, d: 40000 }]);
    expect((await gia('1')).totals.total).toBe('100000');
    await k.ok(k.goi('ql', 'POST', '/kiot/tra-hang', { quay: Q, sale_no: s.sale_no, lines: [{ line_key: '1', qty: '3' }], reason: 'Đổi ý' }));
    expect((await gia('1')).totals.total).toBe('80000');
    await tat(c);
  });

  it('lô vừa bị đơn khác lấy mất trong lúc chốt: từ chối cả đơn, không giảm nhầm cho lô khác', async () => {
    const c = await luu('fixed_price', [{ type: 'fixed_price', item_id: AO, price: '70000', lots: { lot_nos: ['can'] } }]), g = await gia('2');
    expect(g.totals.total).toBe('140000');
    const db = new pg.Client({ connectionString: process.env.TEST_DATABASE_URL });
    await db.connect();
    try {
      await db.query('BEGIN');
      await db.query('SELECT 1 FROM kiot_stock_balance WHERE tenant_id = $1 AND kho = $2 AND item_id = $3 FOR UPDATE', [A, KHO, AO]);
      const cho = ban(g, '2').then((x) => x);
      await new Promise((ok) => setTimeout(ok, 700)); // đơn đã tính khuyến mại, đang chờ khoá kho
      await db.query("INSERT INTO kiot_lot_move (tenant_id, lot_id, item_id, kho, qty_base, how, doc_ref, created_by) SELECT $1, id, item_id, $2, -2, 'count', 'thu', 'thu' FROM kiot_lot WHERE tenant_id = $1 AND item_id = $3 AND lot_no = 'CAN'", [A, KHO, AO]);
      await db.query('COMMIT');
      expect(ma(await cho)).toEqual([409, 'PROMO_CHANGED']);
    } finally { await db.end(); }
    expect((await gia('2')).totals.total).toBe('200000');
    await demLo();
    expect((await k.ok(ban(await gia('2'), '2'))).totals.total).toBe('140000');
    await demLo();
    await tat(c);
  });

  it('mua hàng cận hạn tặng quà, quà theo tổng tiền hàng của lô: đếm phần thuộc lô', async () => {
    const c = await luu('buy_get', [{ type: 'buy_get', buy: [{ item_id: AO, qty: '2' }], gifts: [{ item_id: QUA, qty: 1 }], lots: { exp_within_days: 30 } }]);
    expect([(await gia('1')).promo.rows.length, (await gia('5')).promo.rows.map((r: Row) => r.gift_qty)]).toEqual([0, ['1']]);
    await tat(c);
    const d = await luu('order_gift', [{ type: 'order_gift', gifts: [{ item_id: QUA, qty: 1 }], lots: { lot_nos: ['XA'] } }], { options: { min_order_total: '250000' } });
    expect([(await gia('4')).promo.rows.length, (await gia('7')).promo.rows.length]).toEqual([0, 1]);
    await tat(d);
  });
});

describe('L2-KM5 kênh bán và thông tin khách', () => {
  it('chương trình theo kênh: nguồn trên báo giá và chốt đơn quyết định; đổi kênh lúc chốt thì báo giá lại', async () => {
    const c = await luu('percent', [{ type: 'percent', item_id: AO, pct: '10' }], { options: { channel_kinds: ['online'] } }), g = await gia('1', { source: 'ZALO' });
    expect([(await gia('1')).totals.total, g.totals.total]).toEqual(['100000', '90000']);
    expect(ma(await ban(g, '1'))).toEqual([409, 'PROMO_CHANGED']);
    expect((await k.ok(ban(g, '1', { source: 'ZALO' }))).totals.total).toBe('90000');
    await tat(c);
  });

  it('chương trình bắt buộc thông tin khách: báo giá nêu trường thiếu, chốt đơn bị chặn; bổ sung đủ thì bán được', async () => {
    const c = await luu('percent', [{ type: 'percent', item_id: AO, pct: '10' }], { options: { require_customer: ['phone', 'address'] } }), P = '0979100001', g = await gia('1');
    expect([g.totals.total, g.promo.need_customer]).toEqual(['90000', [{ program_id: c.id, code: c.code, fields: ['phone', 'address'], text: `Chương trình ${c.code} cần SĐT, Địa chỉ của khách: chọn hoặc bổ sung khách rồi thanh toán lại` }]]);
    expect(ma(await ban(g, '1'))).toEqual([400, 'PROMO_NEED_CUSTOMER']);
    const kh = { partner_phone: P, partner_name: 'Khách thử' };
    expect((await gia('1', kh)).promo.need_customer[0].fields).toEqual(['address']);
    expect(ma(await ban(g, '1', kh))).toEqual([400, 'PROMO_NEED_CUSTOMER']);
    await pgq("INSERT INTO kiot_khach (tenant_id, code, name, phone, address, created_by, updated_by) VALUES ($1, $2, 'Khách thử', $2, 'Số 1 phố Thử', 'thu', 'thu')", [A, P]);
    expect((await gia('1', kh)).promo.need_customer).toEqual([]);
    expect((await k.ok(ban(g, '1', kh))).totals.total).toBe('90000');
    // không chọn chương trình thì không đòi thông tin
    const khong = await gia('1', { promo: { auto_select: false } });
    expect([khong.promo.need_customer, (await ban(khong, '1')).statusCode]).toEqual([[], 201]);
    await tat(c);
  });
});
