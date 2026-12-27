// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer kernel
// [2026-12-27 12:36 PM Johnny Chu - Chu Hoàng Anh] L2-KM1 — từng luật khuyến mại, số tính tay; luật và chỗ mã ở open-pos ghi tại từng nhóm
import { describe, expect, it } from 'vitest';
import { computePromotions, type PromoInput, type PromoLine, type PromoProgram, type PromoRule } from '../src/index.js';

const UNITS: Record<string, [string, string][]> = { SUA: [['Hộp', '1'], ['Lốc', '4']], BANH: [['Gói', '1']], TA: [['Bịch', '1']], QUA: [['Cái', '1']], LY: [['Cái', '1']] };
const NOW = { ms: 1_793_586_600_000, weekday: 1, time: '10:30', date: '2026-11-02' };
const pg = (id: string, kind: PromoProgram['kind'], rules: PromoRule[], over: Partial<PromoProgram> = {}): PromoProgram =>
  ({ id, code: `KM-${id}`, name: `KM ${id}`, kind, active: true, autoApply: true, priority: 0, startAt: null, endAt: null, branches: [], allowStack: false, rules, ...over });
const ln = (key: string, sku: string, qty: string, unitPrice: string, over: Partial<PromoLine> = {}): PromoLine => ({ key, sku, unit: UNITS[sku]![0]![0], unitRatio: '1', unitPrice, qty, ...over });
const run = (programs: PromoProgram[], lines: PromoLine[], over: Partial<PromoInput> & { stock?: Record<string, string> } = {}) => {
  const { stock = {}, ...rest } = over;
  return computePromotions({ programs, lines, now: NOW, branch: 'CN01', ...rest,
    lookups: { unitRatio: (s, u) => (u === undefined ? UNITS[s]?.[0]?.[1] : UNITS[s]?.find((x) => x[0] === u)?.[1]) ?? null, stock: (s) => stock[s], ...rest.lookups } });
};
const totals = (o: ReturnType<typeof run>) => Object.fromEntries(Object.entries(o.lineDiscounts).map(([k, v]) => [k, v.total]));
const pct = (sku: string, p: string, over = {}): PromoRule => ({ type: 'percent', sku, pct: p, ...over });

describe('chương trình nào đang chạy (engine.ts:52-160)', () => {
  const lines = [ln('a', 'BANH', '1', '10000')], applied = (over: Partial<PromoProgram>, input: Partial<PromoInput> = {}) => run([pg('1', 'percent', [pct('BANH', '10')], over)], lines, input).applied.length;
  it('trong thời gian, đúng cửa hàng, đang bật mới áp', () => {
    expect([applied({}), applied({ startAt: NOW.ms, endAt: NOW.ms }), applied({ branches: ['CN01', 'CN02'] })]).toEqual([1, 1, 1]);
    expect([applied({ active: false }), applied({ autoApply: false }), applied({ startAt: NOW.ms + 1 }), applied({ endAt: NOW.ms - 1 }), applied({ branches: ['CN02'] })]).toEqual([0, 0, 0, 0, 0]);
  });
  it('khung giờ tính cả hai đầu và chạy được qua đêm', () => {
    const at = (time: string) => applied({ schedule: { timeStart: '22:00', timeEnd: '02:00' } }, { now: { ...NOW, time } });
    expect([at('22:00'), at('23:59'), at('02:00'), at('02:01'), at('21:59')]).toEqual([1, 1, 1, 0, 0]);
    expect([applied({ schedule: { timeStart: '08:00', timeEnd: '10:30' } }), applied({ schedule: { timeStart: '10:31', timeEnd: '12:00' } })]).toEqual([1, 0]);
    expect([applied({ schedule: { weekdays: [1, 7] } }), applied({ schedule: { weekdays: [2] } })]).toEqual([1, 0]);
  });
  it('sinh nhật: đúng ngày, cùng tháng, cùng tuần ISO; không có khách hoặc không ngày sinh thì không áp', () => {
    const on = (mode: 'day' | 'week' | 'month', birthday?: string) => applied({ conditions: { birthday: mode } }, birthday ? { customer: { code: 'K1', birthday } } : {});
    expect([on('day', '1990-11-02'), on('day', '1990-11-03'), on('month', '1990-11-30'), on('month', '1990-12-02')]).toEqual([1, 0, 1, 0]);
    expect([on('week', '1990-11-08'), on('week', '1990-11-09'), on('week', '1990-11-01'), on('day')]).toEqual([1, 0, 0, 0]);
  });
  it('đơn chưa đủ giá trị tối thiểu, hoặc giỏ không có mã trong phạm vi thì không áp', () => {
    expect([applied({ conditions: { minOrderTotal: '10000' } }), applied({ conditions: { minOrderTotal: '10001' } }), applied({ scopeSkus: ['BANH'] }), applied({ scopeSkus: ['SUA'] })]).toEqual([1, 0, 1, 0]);
  });
});

describe('giảm giá (engine.ts:523-1000, 1047-1115)', () => {
  it('giá cố định theo lốc: 9 hộp có 2 lốc, giảm phần chênh của 2 lốc', () => {
    const rule: PromoRule = { type: 'fixed_price', sku: 'SUA', unit: 'Lốc', price: '30000' };
    expect(totals(run([pg('1', 'fixed_price', [rule])], [ln('a', 'SUA', '9', '8000')]))).toEqual({ a: '4000' });
    expect(totals(run([pg('1', 'fixed_price', [{ ...rule, minQty: 3 }])], [ln('a', 'SUA', '9', '8000')]))).toEqual({});
    expect(totals(run([pg('1', 'fixed_price', [{ ...rule, price: '33000' }, { type: 'fixed_price', sku: 'SUA', price: '7000' }])], [ln('a', 'SUA', '9', '8000')]))).toEqual({ a: '9000' });
  });
  it('nhiều bậc %: lấy bậc số lượng cao nhất đạt được', () => {
    const p = pg('1', 'percent', [pct('BANH', '20'), pct('BANH', '5', { minQty: 3 }), pct('BANH', '10', { minQty: 6 })]);
    expect([2, 3, 6].map((q) => totals(run([p], [ln('a', 'BANH', String(q), '10000')])).a)).toEqual(['4000', '1500', '6000']);
  });
  it('trần giảm cho cả dòng, hoặc cho mỗi sản phẩm', () => {
    const cap = (maxMode: 'line' | 'unit') => totals(run([pg('1', 'percent', [pct('BANH', '50', { maxDiscount: '3000', maxMode })])], [ln('a', 'BANH', '4', '10000')])).a;
    expect([cap('line'), cap('unit')]).toEqual(['3000', '12000']);
  });
  it('giảm tiền mỗi bộ không quá tiền dòng', () => {
    const rule: PromoRule = { type: 'percent', sku: 'SUA', unit: 'Lốc', amount: '5000' };
    expect(totals(run([pg('1', 'percent', [rule])], [ln('a', 'SUA', '8', '8000')]))).toEqual({ a: '10000' });
    const over = run([pg('1', 'percent', [{ ...rule, amount: '99000' }])], [ln('a', 'SUA', '4', '8000')]);
    expect([totals(over), over.applied[0]?.discount]).toEqual([{ a: '32000' }, '32000']);
  });
  it('combo nhóm: đủ số mã khác nhau thì giảm mức combo, chưa đủ thì theo bậc số lượng của từng mã', () => {
    const p = pg('1', 'pool_combo', [{ type: 'pool_combo', skus: ['SUA', 'BANH'], tiers: [{ minQty: 2, pct: '3' }, { minQty: 4, pct: '5' }], comboPct: '7' }]);
    expect(totals(run([p], [ln('a', 'SUA', '1', '10000'), ln('b', 'BANH', '1', '20000')]))).toEqual({ a: '700', b: '1400' });
    expect(totals(run([p], [ln('a', 'SUA', '4', '10000')]))).toEqual({ a: '2000' });
    expect(totals(run([p], [ln('a', 'SUA', '1', '10000')]))).toEqual({});
  });
  it('dòng giảm tay không nhận khuyến mại nhưng vẫn tính vào tổng đơn', () => {
    const p = pg('1', 'percent', [pct('BANH', '10')], { conditions: { minOrderTotal: '30000' } });
    expect(totals(run([p], [ln('a', 'BANH', '1', '10000'), ln('b', 'BANH', '2', '10000', { excluded: true })]))).toEqual({ a: '1000' });
  });
});

describe('chọn chương trình (selection.ts:296-442)', () => {
  const p5 = pg('0001', 'percent', [pct('BANH', '5')]), p8 = pg('0002', 'percent', [pct('BANH', '8')]);
  const lines = [ln('a', 'BANH', '1', '10000')];
  it('một mã có hai chương trình giảm: tự chọn chương trình tạo sau, chương trình kia bị khoá', () => {
    const o = run([p8, p5], lines);
    expect(o.selected).toEqual(['discount:0002:BANH']);
    expect(o.rows.map((r) => [r.programId, r.selected, r.blocked])).toEqual([['0002', true, ''], ['0001', false, 'conflict']]);
    expect(totals(o)).toEqual({ a: '800' });
  });
  it('giữ lựa chọn của thu ngân; bỏ chọn rồi thì không tự chọn lại', () => {
    expect(totals(run([p8, p5], lines, { selected: ['discount:0001:BANH'] }))).toEqual({ a: '500' });
    expect(totals(run([p8, p5], lines, { selected: [], autoSelect: false }))).toEqual({});
  });
  it('hai chương trình trùng mã chỉ cùng áp khi cả hai cho cộng dồn', () => {
    const both = ['discount:0001:BANH', 'discount:0002:BANH'], pick = (a: boolean, b: boolean) => totals(run([{ ...p5, allowStack: a }, { ...p8, allowStack: b }], lines, { selected: both, autoSelect: false })).a;
    expect([pick(true, true), pick(true, false), pick(false, false)]).toEqual(['1300', '800', '800']);
  });
  it('chương trình nhiều mã chỉ giảm cho mã được chọn', () => {
    const p = pg('0003', 'percent', [pct('BANH', '10'), pct('SUA', '10')]);
    expect(totals(run([p], [...lines, ln('b', 'SUA', '1', '8000')], { selected: ['discount:0003:SUA'], autoSelect: false }))).toEqual({ b: '800' });
  });
});

describe('mã giảm giá (engine.ts:37-50, 1025-1130)', () => {
  const vc = (rule: Partial<Extract<PromoRule, { type: 'voucher' }>>) => pg('9', 'voucher', [{ type: 'voucher', mode: 'amount', value: '10000', ...rule }], { code: 'GIAM' });
  const lines = [ln('a', 'BANH', '1', '10000'), ln('b', 'SUA', '1', '10000'), ln('c', 'TA', '1', '10000')];
  it('chia tiền voucher theo thành tiền, dư 1 đồng vào mã nhỏ trước, tổng đúng bằng tiền voucher', () => {
    expect(totals(run([vc({})], lines, { coupons: ['GIAM'] }))).toEqual({ a: '3334', b: '3333', c: '3333' });
    expect(run([vc({})], lines).applied).toEqual([]);
  });
  it('giảm % có trần, đơn tối thiểu', () => {
    const amount = (rule: object) => run([vc(rule)], lines, { coupons: ['GIAM'] }).applied[0]?.discount;
    expect([amount({ mode: 'percent', value: '5' }), amount({ mode: 'percent', value: '50', maxDiscount: '7000' }), amount({ minOrder: '30000' }), amount({ minOrder: '30001' })]).toEqual(['1500', '7000', '10000', undefined]);
  });
  it('mỗi lý do từ chối có mã riêng', () => {
    const err = (p: PromoProgram, code = 'GIAM', over: Partial<PromoInput> = {}, used = { total: 0, byCustomer: 0 }) =>
      run([p], lines, { coupons: [code], ...over, lookups: { unitRatio: () => '1', stock: () => undefined, used: () => used } }).couponErrors[code]?.code;
    const kh = { customer: { code: 'K1' } };
    expect([err(vc({}), ' '), err(vc({}), 'giam'), err({ ...vc({}), endAt: 1 }), err({ ...vc({}), branches: ['CN02'] }), err({ ...vc({}), schedule: { weekdays: [3] } }), err(vc({ minOrder: '99000' }))])
      .toEqual(['COUPON_EMPTY', 'COUPON_UNKNOWN', 'COUPON_UNKNOWN', 'COUPON_WRONG_BRANCH', 'COUPON_OFF_SCHEDULE', 'COUPON_NOT_ELIGIBLE']);
    expect([err(vc({ totalQty: 2 }), 'GIAM', {}, { total: 2, byCustomer: 0 }), err(vc({}), 'GIAM', kh, { total: 1, byCustomer: 1 }), err(vc({ perCustomer: 0 }), 'GIAM', kh, { total: 1, byCustomer: 1 }), err(vc({}), 'GIAM', {}, { total: 1, byCustomer: 1 })])
      .toEqual(['COUPON_USED_UP', 'COUPON_CUSTOMER_USED', undefined, undefined]);
  });
  it('mã nhập tay thắng dòng tự áp của cùng chương trình: không giảm hai lần', () => {
    expect(totals(run([pg('1', 'percent', [pct('BANH', '10')])], [lines[0]!], { coupons: ['KM-1'] }))).toEqual({ a: '1000' });
  });
});
