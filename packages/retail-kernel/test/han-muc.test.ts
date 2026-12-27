// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer kernel
// [2026-12-27 02:49 PM Johnny Chu - Chu Hoàng Anh] L2-KM4 — hạn mức số lượng của chương trình: ca và số theo open-pos react/src/features/promotions/promoLimits.test.ts, comboLimits.test.ts.
import { describe, expect, it } from 'vitest';
import { budgetLevel, applyPromoLimits, limitNote, remainingOf, type PromoUse, type QuoteLineInput, type Remaining } from '../src/index.js';

const use = (lineKey: string, o: Partial<PromoUse> = {}): PromoUse => ({ lineKey, programId: 'P', code: 'KM', name: 'KM', viaCoupon: false, discount: '0', giftKey: '', buySku: '', qtyBase: '1', bundles: [], ...o });
const ban = (lineKey: string, qty: string, discountGross?: string): QuoteLineInput => ({ lineKey, itemId: lineKey, qty, ...(discountGross ? { discountGross } : {}) });
const qua = (lineKey: string, qty: string): QuoteLineInput => ({ lineKey, itemId: lineKey, qty, isGift: true });
const lim = (gift: string | null, discountQty: string | null) => new Map<string, Remaining>([['P', { gift, discountQty }]]);
const kep = (lines: QuoteLineInput[], uses: PromoUse[], r: Map<string, Remaining>, ratio = '1') => applyPromoLimits({ lines, uses }, () => ratio, r);
const dong = (o: ReturnType<typeof kep>) => [o.lines.map((l) => [l.lineKey, l.qty, l.discountGross ?? '0']), o.uses.map((u) => [u.lineKey, u.qtyBase, u.discount])];

describe('L2-KM4 số còn lại', () => {
  it('lấy số nhỏ hơn giữa tổng còn và cửa hàng còn; mức riêng thắng mức chung; bỏ phần lẻ, không âm; không khai thì không giới hạn', () => {
    const part = { total: '10', perShop: '5', shops: { CN2: '8' } };
    expect([remainingOf(part, 'CN1', { total: '6', shop: '2' }), remainingOf(part, 'CN2', { total: '1', shop: '2' }), remainingOf(part, 'CN1', { total: '1', shop: '9' })]).toEqual(['3', '6', '0']);
    expect([remainingOf(undefined, 'CN1', { total: '9', shop: '9' }), remainingOf({ shops: { CN2: '1' } }, 'CN1', { total: '9', shop: '9' }), remainingOf({ total: '3' }, 'CN1', { total: '0.5', shop: '0' })]).toEqual([null, null, '2']);
  });
});

describe('L2-KM4 kẹp quà', () => {
  const g = (k: string, q: string) => use(k, { giftKey: `gift:${k}`, qtyBase: q });
  it('cộng dồn mọi dòng quà: còn 3, hai dòng 2 + 2 thành 2 + 1; đủ phần thì giữ nguyên', () => {
    const r = kep([ban('a', '4'), qua('g1', '2'), qua('g2', '2')], [g('g1', '2'), g('g2', '2')], lim('3', null));
    expect([dong(r), r.cuts]).toEqual([[[['a', '4', '0'], ['g1', '2', '0'], ['g2', '1', '0']], [['g1', '2', '0'], ['g2', '1', '0']]], [{ programId: 'P', kind: 'gift', applied: '3' }]]);
    expect(kep([qua('g1', '2')], [g('g1', '2')], lim('2', null)).cuts).toEqual([]);
  });
  it('còn 0: bỏ dòng quà, phần giảm của chương trình vẫn giữ', () => {
    const r = kep([ban('a', '1', '10000'), qua('g1', '1')], [use('a', { discount: '10000' }), g('g1', '1')], lim('0', null));
    expect(dong(r)).toEqual([[['a', '1', '10000']], [['a', '1', '10000']]]);
  });
  it('quà bán theo hộp 12: chỉ tặng hộp nguyên trong phần còn lại; món rẻ nhất không tính vào hạn mức quà', () => {
    expect(dong(kep([qua('g1', '3')], [g('g1', '36')], lim('30', null), '12'))).toEqual([[['g1', '2', '0']], [['g1', '24', '0']]]);
    expect(kep([qua('g1', '3')], [use('g1', { giftKey: 'cheapest:P:0', qtyBase: '3' })], lim('0', null)).cuts).toEqual([]);
  });
});

describe('L2-KM4 kẹp hàng được giảm', () => {
  it('còn 3, dòng 5: chỉ 3 được giảm, tiền chia theo tỉ lệ tròn đồng', () => {
    const r = kep([ban('a', '5', '50001')], [use('a', { discount: '50001', qtyBase: '5' })], lim(null, '3'));
    expect([dong(r), limitNote('KM', r.cuts[0]!, false)]).toEqual([[[['a', '5', '30001']], [['a', '3', '30001']]], 'Chương trình KM hết hạn mức, còn giảm 3 sản phẩm (phần còn lại giá thường)']);
  });
  it('đếm theo ĐVT nhỏ nhất (2 thùng 12, còn 18) và cộng dồn các dòng (còn 4, dòng 3 + 3)', () => {
    expect(dong(kep([ban('a', '2', '24000')], [use('a', { discount: '24000', qtyBase: '24' })], lim(null, '18'), '12'))).toEqual([[['a', '2', '18000']], [['a', '18', '18000']]]);
    const hai = [use('a', { discount: '30000', qtyBase: '3' }), use('b', { discount: '30000', qtyBase: '3' })];
    expect(dong(kep([ban('a', '3', '30000'), ban('b', '3', '30000')], hai, lim(null, '4')))[1]).toEqual([['a', '3', '30000'], ['b', '1', '10000']]);
  });
  it('còn 0: dòng về giá thường, không mang chương trình; phần giảm của chương trình khác giữ nguyên', () => {
    const r = kep([ban('a', '2', '25000')], [use('a', { discount: '20000', qtyBase: '2' }), use('a', { programId: 'K', discount: '5000', qtyBase: '2' })], lim(null, '0'));
    expect([r.lines, r.uses.map((u) => u.programId), limitNote('KM', r.cuts[0]!, true)]).toEqual([[{ lineKey: 'a', itemId: 'a', qty: '2', discountGross: '5000' }], ['K'], 'Chương trình KM hết hạn mức, không áp cho đơn này']);
    expect(kep([ban('a', '2', '20000')], [use('a', { discount: '20000', qtyBase: '2' })], lim(null, '0')).lines).toEqual([{ lineKey: 'a', itemId: 'a', qty: '2' }]);
  });
});

describe('L2-KM4 combo kẹp trọn bộ', () => {
  const b = (times: number, qtyBase: string, amount: string, code = 'KM') => ({ code, name: code, times, qtyBase, amount });
  const don = (times: number, q: string, tien: string) => [['k', 'm'].map((x) => ban(x, q, tien)), ['k', 'm'].map((x) => use(x, { discount: tien, qtyBase: q, bundles: [b(times, q, tien)] }))] as const;
  it('còn 3, giỏ 2 bộ × 2 đơn vị: giữ trọn 1 bộ, không giảm nửa bộ; còn 1 thì không giữ bộ nào', () => {
    const [l, u] = don(2, '2', '18000'), r = kep([...l], [...u], lim(null, '3'));
    expect([dong(r)[1], r.uses[0]!.bundles, r.cuts[0]!.applied]).toEqual([[['k', '1', '9000'], ['m', '1', '9000']], [b(1, '1', '9000')], '2']);
    const [l1, u1] = don(1, '1', '9000'), r1 = kep([...l1], [...u1], lim(null, '1'));
    expect([r1.uses, r1.lines.map((x) => x.discountGross)]).toEqual([[], [undefined, undefined]]);
  });
  it('hai bộ khác nhau: bộ đầu giữ trước, bộ sau thiếu phần thì bỏ, dòng dùng chung chỉ mất phần của bộ bị bỏ', () => {
    const uses = [use('k', { discount: '14000', qtyBase: '2', bundles: [b(1, '1', '9000', 'B1'), b(1, '1', '5000', 'B2')] }), use('m', { discount: '9000', qtyBase: '1', bundles: [b(1, '1', '9000', 'B1')] }), use('n', { discount: '5000', qtyBase: '1', bundles: [b(1, '1', '5000', 'B2')] })];
    const r = kep([ban('k', '2', '14000'), ban('m', '1', '9000'), ban('n', '1', '5000')], uses, lim(null, '3'));
    expect(dong(r)).toEqual([[['k', '2', '9000'], ['m', '1', '9000'], ['n', '1', '0']], [['k', '1', '9000'], ['m', '1', '9000']]]);
    expect(kep([ban('k', '2', '14000'), ban('m', '1', '9000'), ban('n', '1', '5000')], uses, lim(null, '4')).cuts).toEqual([]);
  });
});

describe('L2-KM4 ngân sách', () => {
  it('ngân sách chỉ báo mức: đúng 80% là sắp hết, đúng 100% chưa vượt, hơn 1 xu là vượt; ngân sách 0 vượt ngay khi có tiền giảm; không khai thì không báo', () => {
    expect(['79999.99', '80000', '100000', '100000.01'].map((u) => budgetLevel(u, '100000'))).toEqual(['', 'near', 'near', 'over']);
    expect([budgetLevel('0', '0'), budgetLevel('1', '0'), budgetLevel('999999', undefined)]).toEqual(['', 'over', '']);
  });
});
