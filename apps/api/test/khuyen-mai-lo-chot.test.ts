// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 07:33 PM Johnny Chu - Chu Hoàng Anh] L2-KM5 — giá khuyến mại theo lô phải chốt được ngay ở lần báo giá đó: món rẻ nhất tách khỏi dòng, đổi hàng có lô quay về trước khi bán. Lô ghi sổ phải là lô đã được giảm.
import { Kysely, PostgresDialect } from 'kysely';
import pg from 'pg';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { day, khung, pgq } from './quy-khung.js';
import { phanLo } from '../src/ton-kho/lo.js';

const A = 1_250_000 + (Date.now() % 9000);
let k: Awaited<ReturnType<typeof khung>>, Q = '', KHO = '', AO = '', QUA = '', n = 0;
type Row = Record<string, any>;
const bat: Row[] = [];
const luu = async (kind: string, rules: Row[], o: Row = {}): Promise<Row> => { const c = await k.ok(k.goi('ql', 'POST', '/kiot/khuyen-mai', { code: `D${++n}`, name: `CT ${n}`, kind, active: true, rules, ...o })); bat.push(c); return c; };
const giam = (lots: Row, pct = '20', o: Row = {}) => luu('percent', [{ type: 'percent', item_id: AO, pct, lots }], o);
const dong = (...qty: string[]): Row[] => qty.map((q, i) => ({ line_key: String(i + 1), item_id: AO, qty: q }));
const gia = (lines: Row[], promo: Row = {}): Promise<Row> => k.ok(k.goi('ql', 'POST', '/kiot/ban-hang/bao-gia', { quay: Q, lines, promo }));
const chon = (g: Row) => ({ selected: g.promo.selected, fingerprint: g.promo.fingerprint });
const ban = (g: Row, lines: Row[]) => k.goi('ql', 'POST', '/kiot/ban-hang', { quay: Q, lines, promo: chon(g), payments: [{ method: 'TM', amount: g.totals.total }] });
const banThang = (qty: string): Promise<Row> => k.ok(k.goi('ql', 'POST', '/kiot/ban-hang', { quay: Q, lines: dong(qty), payments: [{ method: 'TM', amount: `${Number(qty) * 100000}` }] }));
const doi = (cu: Row, tra: string, g: Row, lines: Row[]) => k.goi('ql', 'POST', '/kiot/doi-hang', { quay: Q, return: { sale_no: cu.sale_no, lines: [{ line_key: '1', qty: tra }], reason: 'Đổi ý' },
  order: { lines, promo: chon(g), payments: Number(g.totals.total) > Number(tra) * 100000 ? [{ method: 'TM', amount: `${Number(g.totals.total) - Number(tra) * 100000}` }] : [] } });
const lo = async (ref: string) => (await pgq("SELECT m.source_line_key AS k, l.lot_no AS lo, (-x.qty_base)::int AS q FROM kiot_lot_move x JOIN kiot_stock_move m ON m.id = x.move_id JOIN kiot_lot l ON l.id = x.lot_id WHERE x.tenant_id = $1 AND x.doc_ref = $2 ORDER BY 1, 2", [A, ref])).map((r: Row) => `${r.k}:${r.lo}${r.q}`);
const tonLo = async () => Object.fromEntries((await pgq('SELECT l.lot_no AS lo, sum(x.qty_base)::int AS q FROM kiot_lot_move x JOIN kiot_lot l ON l.id = x.lot_id WHERE x.tenant_id = $1 AND x.item_id = $2 GROUP BY 1 HAVING sum(x.qty_base) <> 0 ORDER BY 1', [A, AO])).map((r: Row) => [r.lo, r.q]));
const dem = (tong: string, can: string, xa: string) => k.ok(k.goi('ql', 'POST', '/kiot/ton-kho/kiem-ke', { kho: KHO, lines: [{ item_id: AO, counted: tong, lots: [...(can === '0' ? [] : [{ lot_no: 'CAN', exp_date: day(20), qty: can }]), ...(xa === '0' ? [] : [{ lot_no: 'XA', exp_date: day(300), qty: xa }])] }] }));

beforeAll(async () => {
  k = await khung('kiotkmd', { ql: { tenant: A, role: 'kiot_quan_ly', them: ['kiot:cau-hinh-sua'] } });
  Q = `DQ${k.RUN}`; KHO = `DK${k.RUN}`;
  await k.quay(A, Q, KHO, 'CN1');
  AO = await k.hang('ql', `AD${k.RUN}`, KHO, '20');
  QUA = await k.hang('ql', `QD${k.RUN}`, KHO, '0');
});
afterAll(() => k?.dong());
afterEach(async () => { for (const c of bat.splice(0)) await k.ok(k.goi('ql', 'POST', `/kiot/khuyen-mai/${c.id}/luu-tru`, {})); });

describe('L2-KM5 món rẻ nhất tách khỏi dòng', () => {
  it('hai dòng cùng mặt hàng, một dòng bị tách món rẻ nhất: chốt được ngay, phần tách vẫn lấy lô của dòng gốc', async () => {
    await dem('7', '2', '5');
    await giam({ lot_nos: ['CAN'] }, '20', { allow_stack: true });
    await luu('cheapest_free', [{ type: 'cheapest_free', items: [AO], required: 2, gift_qty: 1 }], { allow_stack: true });
    const lines = dong('2', '1'), rows = (await gia(lines)).promo.rows as Row[], g = await gia(lines, { selected: rows.map((r) => r.key), auto_select: false });
    expect(g.lines.map((l: Row) => [l.line_key, l.qty])).toEqual([['1', '1'], ['2', '1'], ['KM-1', '1']]);
    const s = await k.ok(ban(g, lines));
    expect(await lo(s.sale_id)).toEqual(['1:CAN1', '2:XA1', 'KM-1:CAN1']);
    expect(await tonLo()).toEqual({ XA: 4 });
    await k.ok(k.goi('ql', 'POST', '/kiot/tra-hang', { quay: Q, sale_no: s.sale_no, lines: ['1', '2', 'KM-1'].map((line_key) => ({ line_key, qty: '1' })), reason: 'Đổi ý' }));
    expect(await tonLo()).toEqual({ CAN: 2, XA: 5 });
  });
  it('lô được giảm là lô xa: hàng đã giảm vẫn xuất lô xa, món tặng lấy lô còn lại', async () => {
    await dem('6', '1', '5');
    await giam({ lot_nos: ['XA'] }, '20', { allow_stack: true });
    await luu('cheapest_free', [{ type: 'cheapest_free', items: [AO], required: 3, gift_qty: 1 }], { allow_stack: true });
    const lines = dong('3'), rows = (await gia(lines)).promo.rows as Row[], s = await k.ok(ban(await gia(lines, { selected: rows.map((r) => r.key), auto_select: false }), lines));
    expect([s.totals.total, await lo(s.sale_id)]).toEqual(['160000', ['1:XA2', 'KM-1:CAN1']]);
  });
  it('đơn chờ chuyển khoản lấy hai lô, huỷ đơn thì hàng về đúng từng lô', async () => {
    await dem('7', '2', '5');
    await giam({ lot_nos: ['CAN'] });
    await luu('cheapest_free', [{ type: 'cheapest_free', items: [AO], required: 2, gift_qty: 1 }], { allow_stack: true });
    const g = await gia(dong('3')), s = await k.ok(k.goi('ql', 'POST', '/kiot/ban-hang', { quay: Q, lines: dong('3'), promo: chon(g), payments: [{ method: 'QR', amount: g.totals.total }], qr_wait: true }));
    expect([await lo(s.sale_id), await tonLo()]).toEqual([['1:CAN2', '1:XA1'], { XA: 4 }]);
    await k.ok(k.goi('ql', 'POST', `/kiot/ban-hang/${s.sale_id}/huy`, {}));
    expect(await tonLo()).toEqual({ CAN: 2, XA: 5 });
  });
});

describe('L2-KM5 đổi hàng có lô quay về trước khi bán', () => {
  it('chương trình cho lô xa, khách trả áo lô cận hạn: giảm như đã báo và ghi sổ đúng lô xa', async () => {
    await dem('6', '1', '5');
    const cu = await banThang('1');
    await giam({ lot_nos: ['XA'] });
    const g = await gia(dong('2'));
    expect(g.totals.total).toBe('160000');
    const s = await k.ok(doi(cu, '1', g, dong('2')));
    expect([s.sale.totals.total, await lo(s.sale.sale_id), await tonLo()]).toEqual(['160000', ['1:XA2'], { CAN: 1, XA: 3 }]);
    await k.ok(k.goi('ql', 'POST', '/kiot/tra-hang', { quay: Q, sale_no: s.sale.sale_no, lines: [{ line_key: '1', qty: '2' }], reason: 'Đổi ý' }));
    expect(await tonLo()).toEqual({ CAN: 1, XA: 5 });
  });
  it('kho đã hết lô cận hạn mà khách trả đúng lô đó: chương trình theo lô cận hạn không hiện, đổi vẫn xong, lô trả về nằm lại kho', async () => {
    await dem('6', '1', '5');
    const cu = await banThang('1'), c = await giam({ lot_nos: ['CAN'] }), g = await gia(dong('1'));
    expect([g.promo.selected, g.totals.total]).toEqual([[], '100000']);
    const s = await k.ok(doi(cu, '1', g, dong('1')));
    expect([await lo(s.sale.sale_id), await tonLo()]).toEqual([['1:XA1'], { CAN: 1, XA: 4 }]);
    // máy còn giữ lựa chọn của lần báo giá cũ: từ chối; báo giá lại thì bỏ được lựa chọn đó
    await dem('5', '0', '5');
    expect((await gia(dong('1'), { selected: [`discount:${c.id}`] })).promo.selected).toEqual([]);
  });
  it('chương trình cận hạn đang chọn, trả thêm một cái cùng lô: số được giảm vẫn như đã báo', async () => {
    await dem('7', '2', '5');
    const cu = await banThang('1');
    await giam({ lot_nos: ['CAN'] });
    const g = await gia(dong('2'));
    expect(g.totals.total).toBe('180000');
    const s = await k.ok(doi(cu, '1', g, dong('2')));
    expect([s.sale.totals.total, await lo(s.sale.sale_id), await tonLo()]).toEqual(['180000', ['1:CAN1', '1:XA1'], { CAN: 1, XA: 4 }]);
  });
  it('đổi cái cuối cùng: kho không còn cái nào ngoài cái vừa trả thì bán đúng lô vừa trả, tồn lô về 0', async () => {
    await dem('1', '1', '0');
    const cu = await banThang('1');
    await giam({ lot_nos: ['XA'] });
    const g = await gia(dong('1')), s = await k.ok(doi(cu, '1', g, dong('1')));
    expect([await lo(s.sale.sale_id), await tonLo()]).toEqual([['1:CAN1'], {}]);
  });
  it('quà hết hàng lúc báo giá mà khách trả đúng món đó: đơn mới vẫn chốt như đã báo, không tự thêm quà', async () => {
    await dem('5', '0', '5');
    await k.ok(k.goi('ql', 'POST', '/kiot/ton-kho/kiem-ke', { kho: KHO, lines: [{ item_id: QUA, counted: '1' }] }));
    const cu = await k.ok(k.goi('ql', 'POST', '/kiot/ban-hang', { quay: Q, lines: [{ line_key: '1', item_id: QUA, qty: '1' }], payments: [{ method: 'TM', amount: '100000' }] }));
    await luu('buy_get', [{ type: 'buy_get', buy: [{ item_id: AO, qty: '1' }], gifts: [{ item_id: QUA, qty: 1 }] }]);
    const g = await gia(dong('1')), s = await k.ok(doi(cu, '1', g, dong('1')));
    expect(s.sale.lines.map((l: Row) => [l.item_id, l.is_gift])).toEqual(g.lines.map((l: Row) => [l.item_id, l.is_gift]));
  });
});

describe('L2-KM5 phân lô có lô ưu tiên', () => {
  /** Ghi chuyển động rồi phân lô thẳng; hàng đã lấy không trả lại, ca sau đếm tồn lại. */
  const thu = async (reason: string, moves: [string, string][], uuTien: [string, string, string][]) => {
    const db = new Kysely<never>({ dialect: new PostgresDialect({ pool: new pg.Pool({ connectionString: process.env.TEST_DATABASE_URL!, max: 1 }) }) }), c = new pg.Client({ connectionString: process.env.TEST_DATABASE_URL! });
    await c.connect();
    const ref = `thu:${reason}:${++n}`, id = new Map((await c.query('SELECT lot_no, id::text FROM kiot_lot WHERE tenant_id = $1 AND item_id = $2', [A, AO])).rows.map((r) => [r.lot_no, r.id]));
    try {
      for (const [key, qty] of moves) await c.query("INSERT INTO kiot_stock_move (tenant_id, item_id, kho, qty_base, reason, source_doc_ref, source_line_key, created_by) VALUES ($1, $2, $3, $4, $5, $6, $7, 'thu')", [A, AO, KHO, qty, reason, ref, key]);
      await db.transaction().execute((tx) => phanLo(tx as never, String(A), { ref, reason, saleDate: day(0), uuTien: new Map(uuTien.map(([key, lot, qty]) => [key, [{ lotId: id.get(lot)!, qty }]])) }));
      return await lo(ref);
    } finally { await c.end(); await db.destroy(); }
  };
  it('dòng có lô ưu tiên lấy trước dòng ghi trước nó; dòng thường nhận phần còn lại', async () => {
    await dem('3', '1', '2');
    expect(await thu('sale', [['1', '-1'], ['2', '-1']], [['2', 'CAN', '1']])).toEqual(['1:XA1', '2:CAN1']);
  });
  it('lô ưu tiên đã hết hạn trước ngày bán thì không xuất, lấy lô còn hạn', async () => {
    await k.ok(k.goi('ql', 'POST', '/kiot/ton-kho/kiem-ke', { kho: KHO, lines: [{ item_id: AO, counted: '5', lots: [{ lot_no: 'CU', exp_date: day(-1), qty: '1' }, { lot_no: 'NAY', exp_date: day(0), qty: '1' }, { lot_no: 'NAY2', exp_date: day(0), qty: '1' }, { lot_no: 'XA', exp_date: day(300), qty: '2' }] }] }));
    expect(await thu('sale', [['1', '-1']], [['1', 'NAY2', '1']])).toEqual(['1:NAY21']); // hết hạn đúng ngày bán vẫn là lô ưu tiên
    expect(await thu('sale', [['1', '-1']], [['1', 'CU', '1']])).toEqual(['1:NAY1']);
    await dem('3', '1', '2');
  });
  it('không phải phiếu bán thì bỏ qua lô ưu tiên', async () => {
    expect(await thu('adjust_out', [['1', '-1']], [['1', 'XA', '1']])).toEqual(['1:CAN1']);
  });
});
