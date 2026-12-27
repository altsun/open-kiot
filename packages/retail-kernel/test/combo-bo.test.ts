// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer kernel
// [[2026-12-27 02:28 PM Johnny Chu - Chu Hoàng Anh] L2-KM3 Johnny Chu - Chu Hoàng Anh] L2-KM3 — combo giá cố định theo bộ: ca và số lấy nguyên từ comboV2Vectors của open-ketoan (rule-contracts/sale-promo-v2.ts, NT-BH-144 V1–V7, B2–B5).
import { describe, expect, it } from 'vitest';
import { bundleGroups, computePromotions, promoOrderLines, type BundleRule, type PromoInput, type PromoLine, type PromoProgram } from '../src/index.js';

const NAMES: Record<string, [string, string]> = { 'BI-DO': ['Bí đỏ', 'Quả'], THIT: ['Thịt ba chỉ', 'Gam'], HANH: ['Hành lá', 'Gam'] };
const L = (key: string, sku: string, qty: string, unitPrice: string, them: Partial<PromoLine> = {}): PromoLine => ({ key, sku, unit: NAMES[sku]?.[1] ?? 'Cái', unitRatio: '1', unitPrice, qty, ...them });
const bi = (n: string) => L('bi', 'BI-DO', n, '60000'), thit = (g: string) => L('thit', 'THIT', g, '360'), hanh = L('hanh', 'HANH', '200', '50');
const BI_THIT: BundleRule = { type: 'bundle', code: 'BO-BI-THIT', name: 'Bí đỏ + thịt 500 g', items: [{ sku: 'BI-DO', qty: '1' }, { sku: 'THIT', qty: '0.5', unit: 'Kg' }], price: '200000' };
const BI_HANH: BundleRule = { type: 'bundle', code: 'BO-BI-HANH', name: 'Bí đỏ + hành 200 g', items: [{ sku: 'BI-DO', qty: '1' }, { sku: 'HANH', qty: '0.2', unit: 'Kg' }], price: '65000' };
const bo = (a: string, b: string, price: string, maxTimes?: number): BundleRule => ({ type: 'bundle', code: 'AB', name: 'Bộ A + B', items: [{ sku: a, qty: '1' }, { sku: b, qty: '1' }], price, ...(maxTimes ? { maxTimes } : {}) });
const ct = (rules: BundleRule[], them: Partial<PromoProgram> = {}): PromoProgram => ({ id: '1', code: 'CB', name: 'Combo', kind: 'bundle_combo', active: true, autoApply: true, priority: 1, startAt: null, endAt: null, branches: [], allowStack: false, rules, ...them });
const run = (programs: PromoProgram[], lines: PromoLine[], them: Partial<PromoInput> = {}) => computePromotions({
  programs, lines, now: { ms: 1, weekday: 1, time: '10:00', date: '2026-12-27' }, branch: 'CN1',
  lookups: { unitRatio: (sku, unit) => (unit === 'Kg' ? '1000' : unit === undefined ? '1' : null), stock: () => undefined, describe: (sku) => (NAMES[sku] ? { name: NAMES[sku]![0], unit: NAMES[sku]![1] } : undefined) }, ...them });
/** [mã bộ, số bộ, [dòng, SL thuộc bộ, tiền giảm]…] và lý do. */
const so = (o: ReturnType<typeof run>) => [o.bundles.map((b) => [b.code, b.times, ...b.parts.map((p) => [p.lineKey, p.qtyBase, p.amount])]), o.hints.map((h) => h.text)];

const CA: [string, BundleRule[], PromoLine[], Partial<PromoProgram>, unknown[], string[]][] = [
  ['V1: 1 bí + 0,5 kg thịt → 1 bộ', [BI_THIT], [bi('1'), thit('500')], {}, [['BO-BI-THIT', 1, ['bi', '1', '10000'], ['thit', '500', '30000']]], []],
  ['V2: dư 20 g thịt giá thường', [BI_THIT], [bi('1'), thit('520')], {}, [['BO-BI-THIT', 1, ['bi', '1', '10000'], ['thit', '500', '30000']]], []],
  ['V3 / B3: thiếu 20 g → không thành bộ', [BI_THIT], [bi('1'), thit('480')], {}, [], ['Thiếu 0,02 kg Thịt ba chỉ để thành bộ Bí đỏ + thịt 500 g']],
  ['V4: 2 bí + 1,1 kg thịt → 2 bộ', [BI_THIT], [bi('2'), thit('1100')], {}, [['BO-BI-THIT', 2, ['bi', '2', '20000'], ['thit', '1000', '60000']]], []],
  ['V5: tối đa 1 bộ / đơn', [{ ...BI_THIT, maxTimes: 1 }], [bi('2'), thit('1100')], {}, [['BO-BI-THIT', 1, ['bi', '1', '10000'], ['thit', '500', '30000']]], []],
  ['V6: hai bộ dùng chung bí', [BI_THIT, BI_HANH], [bi('2'), thit('500'), hanh], {}, [['BO-BI-THIT', 1, ['bi', '1', '10000'], ['thit', '500', '30000']], ['BO-BI-HANH', 1, ['bi', '1', '4286'], ['hanh', '200', '714']]], []],
  ['V7: giá bộ cao hơn giá lẻ', [{ ...BI_THIT, price: '260000' }], [bi('1'), thit('500')], {}, [], ['Bí đỏ + thịt 500 g: giá bộ 260.000 không thấp hơn giá lẻ 240.000']],
  ['bộ 1 thiếu hẳn thịt, bộ 2 vẫn áp', [BI_THIT, BI_HANH], [bi('1'), hanh], {}, [['BO-BI-HANH', 1, ['bi', '1', '4286'], ['hanh', '200', '714']]], ['Thiếu 0,5 kg Thịt ba chỉ để thành bộ Bí đỏ + thịt 500 g']],
  ['B2: 3 + 3, tối đa 1 bộ → giảm đúng 1 + 1', [bo('KHOAI', 'MIEN', '120000', 1)], [L('k', 'KHOAI', '3', '69000'), L('m', 'MIEN', '3', '69000')], {}, [['AB', 1, ['k', '1', '9000'], ['m', '1', '9000']]], []],
  ['B3 / B4: bí đã vào bộ trước', [BI_THIT, BI_HANH], [bi('1'), thit('500'), hanh], {}, [['BO-BI-THIT', 1, ['bi', '1', '10000'], ['thit', '500', '30000']]], ['Thiếu 1 quả Bí đỏ (đã vào bộ Bí đỏ + thịt 500 g) để thành bộ Bí đỏ + hành 200 g']],
  ['B5: giảm 46,7% dưới trần cả bộ → đúng giá bộ', [bo('A', 'B', '160000')], [L('a', 'A', '1', '200000'), L('b', 'B', '1', '100000')], {}, [['AB', 1, ['a', '1', '93334'], ['b', '1', '46666']]], []],
  ['B5: giảm 60% → kẹp trần 50% cả bộ', [bo('A', 'B', '120000')], [L('a', 'A', '1', '200000'), L('b', 'B', '1', '100000')], {}, [['AB', 1, ['a', '1', '100000'], ['b', '1', '50000']]], []],
  ['B5: chương trình miễn trần', [bo('A', 'B', '120000')], [L('a', 'A', '1', '200000'), L('b', 'B', '1', '100000')], { legalCapPct: null }, [['AB', 1, ['a', '1', '120000'], ['b', '1', '60000']]], []],
];

describe('L2-KM3 combo giá cố định: vector của Kế toán', () => {
  it.each(CA)('%s', (_t, rules, lines, them, bundles, hints) => {
    const o = run([ct(rules, them)], lines);
    expect(so(o)).toEqual([bundles, hints]);
    const giam = new Map<string, bigint>();
    for (const p of o.bundles.flatMap((b) => b.parts)) giam.set(p.lineKey, (giam.get(p.lineKey) ?? 0n) + BigInt(p.amount));
    expect(Object.fromEntries(Object.entries(o.lineDiscounts).map(([key, d]) => [key, d.total]))).toEqual(Object.fromEntries([...giam].map(([key, v]) => [key, v.toString()])));
    expect(o.selected).toEqual(bundles.length ? ['bundle:1'] : []);
  });
});

describe('L2-KM3 combo trong giỏ', () => {
  it('cùng mã ở hai dòng khác ĐVT: lấy theo thứ tự dòng, tiền theo giá từng dòng', () => {
    const lines = [L('t1', 'THIT', '0.2', '360000', { unit: 'Kg', unitRatio: '1000' }), L('t2', 'THIT', '400', '400'), bi('1')];
    // giá lẻ 72.000 + 120.000 + 60.000 = 252.000, giảm 52.000; dư 2đ về dòng tiền lớn nhất
    expect(so(run([ct([BI_THIT])], lines))[0]).toEqual([['BO-BI-THIT', 1, ['t1', '200', '14857'], ['t2', '300', '24763'], ['bi', '1', '12380']]]);
  });

  it('không cộng dồn với chương trình khác trên cùng mã; mã ngoài bộ vẫn được giảm; bỏ chọn thì không giảm', () => {
    const giam = ct([], { id: '0', code: 'G', kind: 'percent', rules: [{ type: 'percent', sku: 'BI-DO', pct: '10' }, { type: 'percent', sku: 'KHAC', pct: '10' }] as never });
    const lines = [bi('1'), thit('500'), L('x', 'KHAC', '1', '10000')], o = run([ct([BI_THIT]), giam], lines);
    expect([o.selected, o.rows.find((r) => r.key === 'discount:0:BI-DO')?.blocked]).toEqual([['bundle:1', 'discount:0:KHAC'], 'conflict']);
    expect(Object.fromEntries(Object.entries(o.lineDiscounts).map(([key, d]) => [key, d.total]))).toEqual({ bi: '10000', thit: '30000', x: '1000' });
    const off = run([ct([BI_THIT])], lines, { autoSelect: false });
    expect([off.lineDiscounts, off.bundles, off.applied]).toEqual([{}, [], []]);
  });

  it('hai chương trình cho cộng dồn: khoản giảm cộng lại nhưng không quá tiền dòng', () => {
    const giam = ct([], { id: '0', code: 'G', kind: 'percent', allowStack: true, rules: [{ type: 'percent', sku: 'BI-DO', pct: '90' }] as never });
    const o = run([ct([BI_THIT], { allowStack: true }), giam], [bi('1'), thit('500')], { selected: ['bundle:1', 'discount:0:BI-DO'] });
    expect(o.lineDiscounts).toEqual({ bi: { total: '60000', programs: [{ programId: '0', amount: '54000' }, { programId: '1', amount: '6000' }] }, thit: { total: '30000', programs: [{ programId: '1', amount: '30000' }] } });
  });

  it('không nhắc thiếu bộ khi giỏ không có mã nào của bộ, hoặc đơn chưa đủ điều kiện của chương trình', () => {
    expect([run([ct([BI_THIT])], [L('x', 'KHAC', '1', '10000')]).hints, run([ct([BI_THIT], { conditions: { minOrderTotal: '1000000' } })], [bi('1')]).hints, run([ct([BI_THIT])], [bi('1')]).hints.length]).toEqual([[], [], 1]);
  });

  it('hai chương trình có bộ trùng mã vẫn in thành hai bộ', () => {
    const b = { code: 'AB', name: 'Bộ', times: 1, qtyBase: '1', amount: '1000' }, g = bundleGroups([{ lineKey: 'a', unitQty: '2', unitRatio: '1', unitPriceGross: '10000', total: '18000' }], [{ lineKey: 'a', programId: 'P1', bundles: [b] }, { lineKey: 'a', programId: 'P2', bundles: [b] }]);
    expect([g.groups.map((x) => [x.programId, x.parts]), g.rest]).toEqual([['P1', 'P2'].map((p) => [p, [{ lineKey: 'a', qty: '1', gross: '10000', total: '9000' }]]), []]);
  });

  it('bill gom theo bộ: phần dư ngoài bộ in riêng, cộng các phần = tiền dòng; làm tròn dồn vào phần cuối', () => {
    const lines = [bi('2'), thit('520'), hanh], o = run([ct([BI_THIT, BI_HANH])], lines);
    const r = promoOrderLines(lines.map((l) => ({ lineKey: l.key, itemId: l.sku, qty: l.qty })), new Map(lines.map((l) => [l.key, { lineKey: l.key, itemId: l.sku, unit: l.unit, unitPriceGross: l.unitPrice, unitRatio: l.unitRatio }])), o, (s) => s);
    expect(r.uses.map((u) => [u.lineKey, u.discount, u.qtyBase, u.bundles.length])).toEqual([['bi', '14286', '2', 2], ['thit', '30000', '500', 1], ['hanh', '714', '200', 1]]);
    const tien: Record<string, string> = { bi: '105714', thit: '157200', hanh: '9287' }; // hành 1đ lệch do khoản khác của dòng
    const g = bundleGroups(lines.map((l) => ({ lineKey: l.key, unitQty: l.qty, unitRatio: l.unitRatio, unitPriceGross: l.unitPrice, total: tien[l.key]! })), r.uses);
    expect(g.groups.map((x) => [x.name, x.times, x.parts.map((p) => [p.lineKey, p.qty, p.gross, p.total])])).toEqual([
      ['Bí đỏ + thịt 500 g', 1, [['bi', '1', '60000', '50000'], ['thit', '500', '180000', '150000']]],
      ['Bí đỏ + hành 200 g', 1, [['bi', '1', '60000', '55714'], ['hanh', '200', '10000', '9287']]]]);
    expect(g.rest).toEqual([{ lineKey: 'thit', qty: '20', gross: '7200', total: '7200' }]);
  });
});
