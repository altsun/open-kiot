// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer kernel
// [2026-12-27 06:22 PM Johnny Chu - Chu Hoàng Anh] L2-KM5 — khuyến mại theo lô / hạn dùng, theo kênh bán và thông tin khách bắt buộc (thuần).
import { describe, expect, it } from 'vitest';
import { computePromotions, lotMatches, missingCustomer, projectLots, promoOrderLines, shareLots, type LineLot, type PromoLine, type PromoProgram, type PromoRule } from '../src/index.js';

const NOW = { ms: Date.parse('2026-12-27T03:00:00Z'), weekday: 7, time: '10:00', date: '2026-12-27' };
const CT = (rules: PromoRule[], o: Partial<PromoProgram> = {}): PromoProgram => ({ id: 'P1', code: 'CT', name: 'CT', kind: 'percent', active: true, autoApply: true, priority: 1, startAt: null, endAt: null, branches: [], allowStack: false, rules, ...o });
const lo = (lotNo: string, expDate: string | null, qty: string): LineLot => ({ lotNo, expDate, qty });
const dong = (key: string, sku: string, qty: string, lots?: LineLot[], o: Partial<PromoLine> = {}): PromoLine => ({ key, sku, unit: 'Lon', unitRatio: '1', unitPrice: '100000', qty, ...(lots ? { lots } : {}), ...o });
const tinh = (p: PromoProgram | PromoProgram[], lines: PromoLine[], them: object = {}) => computePromotions({ programs: [p].flat(), now: NOW, branch: 'CN1', orderType: 'retail', lines, lookups: { unitRatio: (_s, u) => (u === 'Thùng' ? '12' : '1'), stock: () => '100' }, ...them });
const giam = (r: ReturnType<typeof tinh>) => Object.fromEntries(Object.entries(r.lineDiscounts).map(([k, v]) => [k, v.total]));
const CAN_DATE = { expWithinDays: 30 }, HAI_LO = [lo('L1', '2027-01-05', '1'), lo('L2', '2027-06-01', '2')];

describe('L2-KM5 lô khớp', () => {
  it('còn đúng N ngày và hết hạn hôm nay vẫn khớp; quá hạn, không hạn thì không; tháng, năm, số lô; nhiều tiêu chí phải khớp cả', () => {
    const k = (exp: string | null, f: object, no = 'L1') => lotMatches(lo(no, exp, '1'), f, '2026-12-27');
    expect([k('2027-01-26', CAN_DATE), k('2027-01-27', CAN_DATE), k('2026-12-27', CAN_DATE), k('2026-12-26', CAN_DATE), k(null, CAN_DATE)]).toEqual([true, false, true, false, false]);
    expect([k('2027-01-05', { expMonth: '2027-01' }), k('2027-02-05', { expMonth: '2027-01' }), k('2027-02-05', { expYear: '2027' }), k(null, { expYear: '2027' })]).toEqual([true, false, true, false]);
    expect([k(null, { lotNos: ['l1 '] }), k(null, { lotNos: ['L2'] }), k('2028-01-01', { lotNos: ['L1'], expYear: '2027' })]).toEqual([true, false, false]);
  });

  it('lô dự kiến: hạn gần trước, các dòng cùng mặt hàng lấy nối tiếp, bỏ lô đã hết hạn; mặt hàng không có lô thì không có phần lô', () => {
    const ton = new Map([['I1', [{ lotId: '2', lotNo: 'B', expDate: '2027-06-01', firstDate: '2026-01-01', qty: '5' }, { lotId: '1', lotNo: 'A', expDate: '2027-01-05', firstDate: '2026-01-01', qty: '3' }, { lotId: '3', lotNo: 'CU', expDate: '2026-12-26', firstDate: '2026-01-01', qty: '9' }]]]);
    const r = projectLots([{ key: 'a', itemId: 'I1', qtyBase: '2' }, { key: 'b', itemId: 'I1', qtyBase: '4' }, { key: 'c', itemId: 'I2', qtyBase: '1' }, { key: 'd', itemId: 'I1', qtyBase: '9' }], ton, '2026-12-27');
    expect(Object.fromEntries(r)).toEqual({ a: [{ lotId: '1', ...lo('A', '2027-01-05', '2') }], b: [{ lotId: '1', ...lo('A', '2027-01-05', '1') }, { lotId: '2', ...lo('B', '2027-06-01', '3') }], d: [{ lotId: '2', ...lo('B', '2027-06-01', '2') }] });
  });
});

describe('L2-KM5 giảm theo lô', () => {
  it('chỉ phần hàng thuộc lô khớp được giảm; số lượng được giảm ghi theo phần đó; dòng không biết lô thì không giảm', () => {
    const p = CT([{ type: 'percent', sku: 'A', pct: '20', lots: CAN_DATE }]), r = tinh(p, [dong('a', 'A', '3', HAI_LO)]);
    expect([giam(r), r.applied[0]!.discount]).toEqual([{ a: '20000' }, '20000']);
    const o = promoOrderLines([{ lineKey: 'a', itemId: 'I1', qty: '3' }], new Map([['a', { lineKey: 'a', itemId: 'I1', unit: 'Lon', unitRatio: '1', unitPriceGross: '100000' }]]), r, () => 'I1');
    expect(o.uses.map((u) => [u.discount, u.qtyBase])).toEqual([['20000', '1']]);
    expect(giam(tinh(p, [dong('a', 'A', '3')]))).toEqual({});
  });

  it('hai dòng cùng mã: tiền giảm vào đúng dòng có lô khớp; bán theo thùng chỉ giảm phần lon thuộc lô', () => {
    const p = CT([{ type: 'percent', sku: 'A', pct: '10', lots: CAN_DATE }]);
    expect(giam(tinh(p, [dong('a', 'A', '2', [HAI_LO[1]!]), dong('b', 'A', '1', [HAI_LO[0]!])]))).toEqual({ b: '10000' });
    expect(giam(tinh(p, [dong('a', 'A', '1', [lo('L1', '2027-01-05', '3'), lo('L2', '2027-06-01', '9')], { unit: 'Thùng', unitRatio: '12', unitPrice: '1200000' })]))).toEqual({ a: '30000' });
  });

  it('giá theo lô: mỗi đơn vị thuộc lô bán giá lô, giá lô không thấp hơn giá bán thì không giảm; số lượng tối thiểu đếm trong lô', () => {
    const p = (price: string, minQty = 1) => CT([{ type: 'fixed_price', sku: 'A', price, minQty, lots: { lotNos: ['L2'] } }], { kind: 'fixed_price' }), l = [dong('a', 'A', '3', HAI_LO)];
    expect([giam(tinh(p('70000'), l)), giam(tinh(p('100000'), l)), giam(tinh(p('70000', 3), l)), giam(tinh(p('70000', 2), l))]).toEqual([{ a: '60000' }, {}, {}, { a: '60000' }]);
  });

  it('chồng với chương trình thường cùng mã: cộng dồn đúng tiền từng chương trình, không giảm quá tiền dòng', () => {
    const lots = CT([{ type: 'fixed_price', sku: 'A', price: '1', lots: { expYear: '2027' } }], { id: 'P2', code: 'LO', kind: 'fixed_price', allowStack: true }), thuong = CT([{ type: 'percent', sku: 'A', pct: '50' }], { allowStack: true });
    const l = [dong('a', 'A', '2', [lo('L', '2027-01-01', '2')])], rows = tinh([lots, thuong], l).rows.map((r) => r.key), r = tinh([lots, thuong], l, { selected: rows });
    expect(r.lineDiscounts['a']).toEqual({ total: '200000', programs: [{ programId: 'P1', amount: '100000' }, { programId: 'P2', amount: '100000' }] });
  });
});

describe('L2-KM5 quà theo lô, kênh bán, khách', () => {
  it('mua X tặng Y chỉ đếm hàng mua thuộc lô; quà theo tổng đơn chỉ cộng tiền phần hàng thuộc lô', () => {
    const mua = CT([{ type: 'buy_get', buy: [{ sku: 'A', qty: '2' }], gifts: [{ sku: 'Q', qty: 1 }], lots: CAN_DATE }], { kind: 'buy_get' });
    expect([tinh(mua, [dong('a', 'A', '3', HAI_LO)]).rows.length, tinh(mua, [dong('a', 'A', '5', [lo('L1', '2027-01-05', '4'), lo('L2', null, '1')])]).rows[0]!.giftQty]).toEqual([0, '2']);
    const tong = CT([{ type: 'order_gift', gifts: [{ sku: 'Q', qty: 1 }], lots: CAN_DATE }], { kind: 'order_gift', conditions: { minOrderTotal: '200000' } });
    expect([tinh(tong, [dong('a', 'A', '3', HAI_LO)]).rows.length, tinh(tong, [dong('a', 'A', '9', [lo('L1', '2027-01-05', '4')])]).rows[0]!.giftQty]).toEqual([0, '2']);
  });

  it('kênh bán: theo mã kênh, theo loại kênh, khai cả hai thì phải đúng cả hai; không biết kênh thì không áp', () => {
    const co = (conditions: object, channel?: object) => tinh(CT([{ type: 'percent', sku: 'A', pct: '10' }], { conditions }), [dong('a', 'A', '1')], channel ? { channel } : {}).applied.length, ZALO = { code: 'ZALO', kind: 'online' };
    expect([co({}, ZALO), co({ channels: ['ZALO'] }, ZALO), co({ channels: ['FB'] }, ZALO), co({ channelKinds: ['online'] }, ZALO), co({ channelKinds: ['offline'] }, ZALO), co({ channels: ['ZALO'], channelKinds: ['offline'] }, ZALO), co({ channels: ['ZALO'] }), co({ channelKinds: ['online'] })]).toEqual([1, 1, 0, 1, 0, 0, 0, 0]);
  });

  it('thông tin khách bắt buộc: khách lẻ thiếu hết, chỉ có khoảng trắng cũng là thiếu', () => {
    expect([missingCustomer(['phone', 'tax_code', 'phone'], null), missingCustomer(['phone', 'address', 'birthday'], { phone: '0977000001', address: ' ', birthday: null }), missingCustomer(['name'], { name: 'Lan' })]).toEqual([['phone', 'tax_code'], ['address', 'birthday'], []]);
  });
});

describe('L2-KM5 chia lô của dòng cho phần tách', () => {
  const chia = (parts: [string, string][], first: (l: LineLot) => boolean) => Object.fromEntries([...shareLots(HAI_LO, parts.map(([key, qtyBase]) => ({ key, qtyBase })), first)].map(([k, v]) => [k, v.map((l) => `${l.lotNo}:${l.qty}`)]));
  it('lô được giảm giá ở lại phần còn bán, phần tách nhận lô còn lại; không lô nào chia hai lần', () => {
    expect(chia([['1', '2'], ['KM-1', '1']], () => false)).toEqual({ 1: ['L1:1', 'L2:1'], 'KM-1': ['L2:1'] });
    expect(chia([['1', '2'], ['KM-1', '1']], (l) => l.lotNo === 'L2')).toEqual({ 1: ['L2:2'], 'KM-1': ['L1:1'] });
  });
  it('phần 0 hoặc quá số lô thì không có lô thừa', () => {
    expect(chia([['1', '0'], ['KM-1', '2.5'], ['KM-2', '9']], () => false)).toEqual({ 1: [], 'KM-1': ['L1:1', 'L2:1.5'], 'KM-2': ['L2:0.5'] });
  });
});
