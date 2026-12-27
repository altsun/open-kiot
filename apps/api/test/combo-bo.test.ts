// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 02:28 PM Johnny Chu - Chu Hoàng Anh] L2-KM3 — combo giá cố định theo bộ qua API thật: lưu chương trình, báo giá, chốt đơn, xem lại đơn gom theo bộ.
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { khung, pgq } from './quy-khung.js';

const A = 960000 + (Date.now() % 9000);
let k: Awaited<ReturnType<typeof khung>>;
let Q = '', KHO = '', BI = '', THIT = '';
type Row = Record<string, any>;
const bo = (them: object = {}) => ({ type: 'bundle', code: 'BO1', name: 'Bí + thịt', items: [{ item_id: BI, qty: '1' }, { item_id: THIT, unit: 'Kg', qty: '0.5' }], price: '200000', ...them });
const luu = (code: string, rules: object[], them: object = {}) => k.goi('ql', 'POST', '/kiot/khuyen-mai', { code, name: `CT ${code}`, kind: 'bundle_combo', active: true, rules, ...them });
const dong = (item: string, qty: string, key: string, them: object = {}) => ({ line_key: key, item_id: item, qty, ...them });
const gia = (lines: object[], promo: object = {}): Promise<Row> => k.ok(k.goi('tn', 'POST', '/kiot/ban-hang/bao-gia', { quay: Q, lines, promo }));
const tien = (g: Row) => g.lines.map((l: Row) => [l.line_key, l.discount_gross, l.gross]);

beforeAll(async () => {
  k = await khung('kiotcb', { ql: { tenant: A, role: 'kiot_quan_ly', them: ['kiot:cau-hinh-sua'] }, tn: { tenant: A, role: 'kiot_thu_ngan' } });
  Q = `CB${k.RUN}`; KHO = `CK${k.RUN}`;
  await k.quay(A, Q, KHO, 'CN1');
  BI = await k.hang('ql', `BI${k.RUN}`, KHO, '100');
  THIT = await k.hang('ql', `THIT${k.RUN}`, KHO, '100000', [{ unit: 'Kg', ratio: 1000 }]);
  await k.ok(k.goi('ql', 'PUT', '/kiot/cai-dat/ban-so-le', { on: true, reason: 'bán thịt theo cân', add: [{ item_id: THIT, unit: 'Kg' }] })); // L1-SO-LE: Kg bán số lẻ phải được đánh dấu
  await pgq('UPDATE kiot_gia SET gia = CASE item_id WHEN $2 THEN 60000 ELSE 360 END WHERE tenant_id = $1', [A, BI]);
});
afterEach(async () => { await pgq('UPDATE kiot_khuyen_mai SET archived_at = now(), active = false WHERE tenant_id = $1 AND archived_at IS NULL', [A]); });
afterAll(() => k?.dong());

describe('L2-KM3 combo giá cố định theo bộ', () => {
  it('đủ bộ thì máy tự áp, khách trả đúng giá bộ + phần dư; đơn giữ phần thuộc bộ dù chương trình đổi sau đó', async () => {
    const p = await k.ok(luu('CBO', [bo()])), lines = [dong(BI, '2', '1'), dong(THIT, '520', '2')];
    const g = await gia(lines);
    expect([g.promo.selected, tien(g), g.totals.total]).toEqual([[`bundle:${p.id}`], [['1', '10000', '110000'], ['2', '30000', '157200']], '267200']);
    const bundles = { groups: [{ program_id: p.id, code: 'BO1', name: 'Bí + thịt', times: 1, parts: [{ line_key: '1', qty: '1', gross: '60000', total: '50000' }, { line_key: '2', qty: '500', gross: '180000', total: '150000' }] }],
      rest: [{ line_key: '1', qty: '1', gross: '60000', total: '60000' }, { line_key: '2', qty: '20', gross: '7200', total: '7200' }] };
    expect(g.bundles).toEqual(bundles);
    const s = await k.ok(k.goi('tn', 'POST', '/kiot/ban-hang', { quay: Q, lines, payments: [{ method: 'TM', amount: '267200' }], promo: { selected: g.promo.selected, fingerprint: g.promo.fingerprint } }));
    expect(s.bundles).toEqual(bundles);
    await k.ok(luu('CBO', [bo({ name: 'Tên khác', price: '150000' })], { id: p.id, version: 1 }));
    expect((await k.ok(k.goi('tn', 'GET', `/kiot/ban-hang/${s.sale_id}`))).bundles).toEqual(bundles);
    expect(await pgq('SELECT line_key, qty_base::float8 AS q FROM kiot_sale_khuyen_mai WHERE tenant_id = $1 ORDER BY id', [A])).toEqual([{ line_key: '1', q: 1 }, { line_key: '2', q: 500 }]);
  });

  it('chưa đủ bộ thì nói thiếu gì, kể cả mã chưa có trong giỏ; bán theo Kg vẫn tính đúng bộ', async () => {
    await k.ok(luu('CBO', [bo()]));
    const thieu = await gia([dong(BI, '1', '1')]);
    expect([thieu.promo.hints.map((h: Row) => h.text), thieu.promo.rows, thieu.bundles]).toEqual([[`Thiếu 0,5 kg Hàng THIT${k.RUN} để thành bộ Bí + thịt`], [], { groups: [], rest: [] }]);
    const kg = await gia([dong(BI, '1', '1'), dong(THIT, '0.5', '2', { unit: 'Kg' })]);
    expect([kg.totals.total, kg.bundles.groups[0].parts[1]]).toEqual(['200000', { line_key: '2', qty: '0.5', gross: '180000', total: '150000' }]);
  });

  it('bỏ chọn thì bán giá thường; giảm quá 50% giá lẻ của bộ bị kẹp, chương trình miễn trần thì không', async () => {
    const lines = [dong(BI, '1', '1'), dong(THIT, '500', '2')];
    await k.ok(luu('CBO', [bo({ price: '100000' })]));
    expect([(await gia(lines)).totals.total, (await gia(lines, { auto_select: false })).totals.total]).toEqual(['120000', '240000']);
    await pgq('UPDATE kiot_khuyen_mai SET active = false WHERE tenant_id = $1', [A]);
    await k.ok(luu('CBM', [bo({ price: '100000' })], { options: { legal_cap_pct: null } }));
    expect((await gia(lines)).totals.total).toBe('100000');
  });

  it('từ chối lưu: luật khác loại, mã bộ trùng, một mặt hàng khai hai lần, mặt hàng không có trong danh mục', async () => {
    const loi = async (rules: object[]) => { const r = await luu('CBX', rules); return [r.statusCode, r.json().error?.details?.code]; };
    expect(await loi([{ type: 'percent', item_id: BI, pct: '10' }])).toEqual([400, 'RULE_KIND']);
    expect(await loi([bo(), bo({ name: 'Bộ hai' })])).toEqual([400, 'RULE_KIND']);
    expect((await loi([bo({ items: [{ item_id: BI, qty: '1' }, { item_id: BI, qty: '2' }] })]))[0]).toBe(400);
    expect(await loi([bo({ items: [{ item_id: '01ARZ3NDEKTSV4RRFFQ69G5FAV', qty: '1' }] })])).toEqual([400, 'ITEM_UNKNOWN']);
  });
});
