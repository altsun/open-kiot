// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 07:41 PM Johnny Chu - Chu Hoàng Anh] L2-KM5 — đổi hàng tính khuyến mại, voucher, điểm một lần trước phiếu trả: hạn mức không bị vượt, phần phiếu trả lấy lại thì từ chối, hỏng thì lùi cả giao dịch.
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { day, khung, pgq } from './quy-khung.js';

const A = 1_260_000 + (Date.now() % 9000);
let k: Awaited<ReturnType<typeof khung>>, Q = '', AO = '', MU = '', QUA = '', n = 0;
type Row = Record<string, any>;
const dong = (item: string, qty: string): Row[] => [{ line_key: '1', item_id: item, qty }];
const TM = (amount: string) => (amount === '0' ? [] : [{ method: 'TM', amount }]);
const ban = (item: string, qty: string, tien: string, o: Row = {}): Promise<Row> => k.ok(k.goi('ql', 'POST', '/kiot/ban-hang', { quay: Q, lines: dong(item, qty), payments: TM(tien), ...o }));
const khach = (phone: string): Row => ({ partner_phone: phone, partner_name: `Khách ${phone}` });
const gia = (item: string, qty: string, o: Row = {}): Promise<Row> => k.ok(k.goi('ql', 'POST', '/kiot/ban-hang/bao-gia', { quay: Q, lines: dong(item, qty), promo: {}, ...o }));
const chon = (g: Row) => ({ promo: { selected: g.promo.selected, fingerprint: g.promo.fingerprint } });
const doi = (cu: Row, tra: string, item: string, qty: string, tien: string, o: Row = {}) =>
  k.goi('ql', 'POST', '/kiot/doi-hang', { quay: Q, return: { sale_no: cu.sale_no, lines: [{ line_key: '1', qty: tra }], reason: 'Đổi' }, order: { lines: dong(item, qty), payments: TM(tien), ...o } });
const ma = async (r: ReturnType<typeof doi>) => { const x = await r; return [x.statusCode, JSON.parse(x.body).error?.details?.code ?? x.body]; };
const ct = (kind: string, rules: Row[], options: Row = {}): Promise<Row> => k.ok(k.goi('ql', 'POST', '/kiot/khuyen-mai', { code: `E${++n}`, name: `CT ${n}`, kind, active: true, rules, options }));
const tat = (c: Row) => k.ok(k.goi('ql', 'POST', `/kiot/khuyen-mai/${c.id}/luu-tru`, {}));
/** Mọi thứ một giao dịch đổi hàng có thể ghi. */
const anh = () => pgq(`SELECT (SELECT count(*) FROM kiot_sale WHERE tenant_id = $1)::int AS don, (SELECT count(*) FROM kiot_return WHERE tenant_id = $1)::int AS tra, (SELECT count(*) FROM kiot_stock_move WHERE tenant_id = $1)::int AS dong_kho,
  (SELECT string_agg(item_id || qty_base, ',' ORDER BY item_id) FROM kiot_stock_balance WHERE tenant_id = $1) AS ton, (SELECT count(*) FROM kiot_point_entry WHERE tenant_id = $1)::int AS diem, (SELECT string_agg(code || status, ',' ORDER BY id) FROM kiot_voucher_code WHERE tenant_id = $1) AS voucher`, [A]);

beforeAll(async () => {
  k = await khung('kiotdhk', { ql: { tenant: A, role: 'kiot_quan_ly', them: ['kiot:cau-hinh-sua'] } });
  Q = `EQ${k.RUN}`; const KHO = `EK${k.RUN}`;
  await k.quay(A, Q, KHO, 'CN1');
  AO = await k.hang('ql', `AE${k.RUN}`, KHO, '20');
  MU = await k.hang('ql', `ME${k.RUN}`, KHO, '20');
  QUA = await k.hang('ql', `QE${k.RUN}`, KHO, '20');
});
afterAll(() => k?.dong());

describe('L2-KM5 đổi hàng và phần phiếu trả lấy lại', () => {
  it('hạn mức số lượng giảm giá: suất của đơn cũ chưa về lúc tính, đơn mới giảm đúng như đã báo và không vượt hạn mức', async () => {
    const c = await ct('percent', [{ type: 'percent', item_id: AO, pct: '10' }], { limits: { discount_qty: { total: '3' } } });
    const g1 = await gia(AO, '2'), cu = await ban(AO, '2', '180000', chon(g1)), g = await gia(AO, '2');
    expect(g.totals.total).toBe('190000');
    const s = await k.ok(doi(cu, '2', AO, '2', '10000', chon(g)));
    expect([s.return.total, s.sale.totals.total, s.sale.offset]).toEqual(['180000', '190000', '180000']);
    expect((await pgq('SELECT sum(k.qty_base)::int AS q, sum(k.discount)::int AS d FROM kiot_sale_khuyen_mai k JOIN kiot_sale s ON s.id = k.sale_id WHERE k.tenant_id = $1 AND k.program_id = $2 AND s.doc_ref = $3', [A, c.id, s.sale.sale_id]))[0]).toEqual({ q: 1, d: 10000 });
    await tat(c);
  });

  it('đổi điểm bằng điểm của chính đơn đang trả: từ chối, không ghi gì; bớt phần đổi điểm thì đổi được', async () => {
    await k.ok(k.goi('ql', 'POST', '/kiot/diem/chuong-trinh', { base_version: 0, settings: { earn: true, redeem: true }, tiers: [], policies: [{ code: 'TIEN', title: 'Tích', kind: 'amount', active: true }, { code: 'DOI', title: 'Đổi quà', kind: 'gift', active: true, rewards: [{ code: 'COC', name: 'Cốc', points: 100, item_id: QUA, qty: 1 }] }] }));
    const cu = await ban(AO, '1', '100000', khach('0977000001')), truoc = await anh();
    expect((await gia(MU, '1', { ...khach('0977000001'), redeem: ['DOI.COC'] })).redeem.problems).toEqual([]);
    const r = await doi(cu, '1', MU, '1', '0', { redeem: ['DOI.COC'] });
    expect([r.statusCode, r.json().error.details.code, r.json().error.message]).toEqual([409, 'POINTS_SHORT', expect.stringContaining('bớt phần đổi điểm')]);
    expect(await anh()).toEqual(truoc);
    expect((await k.ok(doi(cu, '1', MU, '1', '0'))).sale.offset).toBe('100000');
  });

  it('voucher do đơn đang trả phát ra: phiếu trả thu hồi nên không dùng được cho đơn mới, cả giao dịch lùi', async () => {
    const d = await k.ok(k.goi('ql', 'POST', '/kiot/voucher/dot', { code: 'DOT', name: 'Đợt', kind: 'next_purchase', issuer: 'shop', discount_value: '50000', item_ids: [MU], valid_from: day(0), auto_rule: { items: [AO], min_qty: '1' } }));
    const cu = await ban(AO, '1', '100000', khach('0977000002')), v = cu.vouchers.issued[0].code, truoc = await anh();
    expect(await ma(doi(cu, '1', MU, '2', '50000', { vouchers: [v] }))).toEqual([409, 'VOUCHER_REVOKED']);
    expect(await anh()).toEqual(truoc);
    // khoá mã của đơn đang trả trước khi khoá chương trình có hạn mức: đơn khác đang giữ mã thì đổi hàng đứng chờ, chưa giữ chương trình
    const c = await ct('percent', [{ type: 'percent', item_id: MU, pct: '10' }], { limits: { discount_qty: { total: '5' } } }), g = await gia(MU, '2'), db = new pg.Client({ connectionString: process.env.TEST_DATABASE_URL! });
    await db.connect();
    try {
      await db.query('BEGIN');
      await db.query('SELECT 1 FROM kiot_voucher_code WHERE tenant_id = $1 AND code = $2 FOR UPDATE', [A, v]);
      const cho = doi(cu, '1', MU, '2', '80000', chon(g)).then((x) => x);
      await new Promise((ok) => setTimeout(ok, 700));
      expect((await db.query('SELECT 1 FROM kiot_khuyen_mai WHERE tenant_id = $1 AND id = $2 FOR UPDATE NOWAIT', [A, c.id])).rowCount).toBe(1);
      await db.query('COMMIT');
      const kq = await cho;
      expect([kq.statusCode, kq.json().data?.sale.totals.total ?? kq.body]).toEqual([201, '180000']);
    } finally { await db.end(); }
    await tat(c);
    await k.ok(k.goi('ql', 'POST', '/kiot/voucher/dot', { id: d.id, code: 'DOT', name: 'Đợt', kind: 'next_purchase', issuer: 'shop', discount_value: '50000', item_ids: [MU], valid_from: day(0), auto_rule: null }));
  });

  it('phiếu trả hỏng (trả quá số đã mua) hoặc tiền thiếu: không đơn, không phiếu, không đổi tồn', async () => {
    const cu = await ban(AO, '1', '100000'), truoc = await anh();
    expect(await ma(doi(cu, '2', MU, '2', '0'))).toEqual([400, 'RETURN_QTY']);
    expect((await doi(cu, '1', MU, '3', '0')).statusCode).toBeGreaterThanOrEqual(400);
    expect(await anh()).toEqual(truoc);
  });
});
