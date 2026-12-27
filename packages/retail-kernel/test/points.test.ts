// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer kernel
// [2026-12-27 04:36 PM Johnny Chu - Chu Hoàng Anh] L2-DIEM — điểm thành viên: hạng, bốn kiểu tích, làm tròn, sổ điểm theo lô. Số mẫu lấy từ open-pos pos-core loyalty/{engine.floor,ledger}.test.ts.
import { describe, expect, it } from 'vitest';
import { availablePoints, earnPoints, expiredPointLots, pointExpiry, reversePoints, takePoints, tierOf, usablePointLots, type PointLot, type PointPolicy, type PointProgram } from '../src/index.js';

const NOW = Date.parse('2026-12-27T03:00:00Z');
const p = (o: Partial<PointPolicy>): PointPolicy => ({ code: 'P1', title: 'P1', kind: 'amount', active: true, priority: 10, start_at: null, end_at: null, branches: [], min_order: '0', max_points: 0, keep_days: 0, earn_rate: '1', earn_unit: '1000', multiplier: '2', items: [], levels: [], ...o });
const TIERS = [{ key: 'vang', name: 'Vàng', min_points: 500, multiplier: '1.25' }, { key: 'moi', name: 'Mới', min_points: 0, multiplier: '1' }];
const prog = (policies: PointPolicy[], o: Partial<PointProgram['settings']> = {}): PointProgram => ({ settings: { earn: true, tier_multiplier: true, ...o }, tiers: TIERS, policies });
const run = (policies: PointPolicy[], total: string, o: { earned?: string; items?: { itemId: string; qtyBase: string }[]; set?: Partial<PointProgram['settings']>; now?: number; branch?: string } = {}) =>
  earnPoints(prog(policies, o.set), { branch: o.branch ?? 'CN1', now: o.now ?? NOW, total, totalEarned: o.earned ?? '0', items: o.items ?? [] });

describe('L2-DIEM điểm tích của đơn', () => {
  it('hạng xếp theo điểm tối thiểu, tính theo tổng đã tích; chưa khai hạng thì "Thành viên"', () => {
    expect([tierOf(TIERS, '499.99').tier.key, tierOf(TIERS, '500').tier.key]).toEqual(['moi', 'vang']);
    expect([tierOf(TIERS, '120'), tierOf(TIERS, '900')].map((t) => [t.next?.key ?? null, t.toNext])).toEqual([['vang', '380'], [null, '0']]);
    expect(tierOf([], '10').tier).toEqual({ key: 'member', name: 'Thành viên', min_points: 0, multiplier: '1' });
  });
  it('theo tiền: phần nguyên của tổng / mức tiền × số điểm; hệ số hạng chỉ áp khi bật', () => {
    expect(run([p({})], '45999').points).toBe(45);
    expect(run([p({ earn_rate: '1.5', earn_unit: '10000' })], '39000').points).toBe(4);
    expect(run([p({})], '46000', { earned: '500' })).toMatchObject({ points: 57, multiplier: '1.25', tier: { key: 'vang' } });
    expect(run([p({})], '46000', { earned: '500', set: { tier_multiplier: false } })).toMatchObject({ points: 46, multiplier: '1' });
  });
  it('mỗi chương trình làm tròn xuống rồi mới cộng, kẹp mức tối đa từng chương trình', () => {
    const half = { earn_rate: '0.5', earn_unit: '1000' };
    expect(run([p(half), p({ ...half, code: 'P2' })], '3000')).toMatchObject({ points: 2, details: [{ code: 'P1', points: 1 }, { code: 'P2', points: 1 }] });
    expect(run([p({ max_points: 10 }), p({ code: 'P2' })], '46000', { earned: '500' }).points).toBe(67);
  });
  it('theo mã hàng: số điểm × phần nguyên của số lượng đơn vị nhỏ nhất', () => {
    const items = [{ itemId: 'A', qtyBase: '2.9' }, { itemId: 'A', qtyBase: '1' }, { itemId: 'B', qtyBase: '5' }];
    expect(run([p({ kind: 'item', items: [{ item_id: 'A', points: '5' }, { item_id: 'C', points: '9' }] })], '100000', { items }).points).toBe(15);
  });
  it('nhân điểm: cộng thêm phần (hệ số − 1), không nhân hệ số hạng', () => {
    expect(run([p({ kind: 'multiply', multiplier: '3' })], '46000', { earned: '500' }).points).toBe(92);
    expect(run([p({ kind: 'multiply', multiplier: '1.5' })], '45000').points).toBe(22);
  });
  it('thưởng theo mức đơn: mức sau đạt được thì ghi đè mức trước', () => {
    const levels = [{ min_amount: '100000', points: 10 }, { min_amount: '300000', points: 50 }, { min_amount: '200000', points: 30 }];
    expect(['99999', '100000', '250000', '300000'].map((t) => run([p({ kind: 'bonus', levels })], t).points)).toEqual([0, 10, 30, 30]);
  });
  it('chưa bật tích, tắt, chưa tới ngày, hết ngày, khác chi nhánh, dưới đơn tối thiểu: không có điểm', () => {
    const none = [p({ active: false }), p({ start_at: '2026-12-27T03:00:01Z' }), p({ end_at: '2026-12-27T02:59:59Z' }), p({ branches: ['CN2'] }), p({ min_order: '50000.01' })];
    expect(none.map((x) => run([x], '50000').points)).toEqual([0, 0, 0, 0, 0]);
    expect(run([p({})], '50000', { set: { earn: false } }).points).toBe(0);
    expect(run([p({ start_at: '2026-12-27T10:00:00+07:00', end_at: '2026-12-27T03:00:00Z', branches: ['CN1'], min_order: '50000' })], '50000').points).toBe(50);
  });
  it('số ngày giữ điểm lấy dài nhất trong các chương trình đã cho điểm; có chương trình 0 ngày thì không hết hạn', () => {
    expect(run([p({ keep_days: 30 }), p({ code: 'P2', keep_days: 90 }), p({ code: 'P3', keep_days: 0, min_order: '900000' })], '50000').keepDays).toBe(90);
    expect(run([p({ keep_days: 30 }), p({ code: 'P2', keep_days: 0 })], '50000').keepDays).toBe(0);
  });
});

const lot = (id: string, remaining: string, expiresAt: string | null, earnedAt = '2026-12-01T00:00:00.000Z'): PointLot => ({ id, remaining, expiresAt, earnedAt });
const T = '2026-12-27T03:00:00.000Z';
describe('L2-DIEM sổ điểm theo lô', () => {
  const lots = [lot('khong-han', '100', null), lot('moi', '30', '2027-02-01T00:00:00.000Z', '2026-12-05T00:00:00.000Z'), lot('cu', '20', '2027-02-01T00:00:00.000Z'), lot('het', '40', T), lot('som', '10', '2027-01-01T00:00:00.000Z')];
  it('trừ lô hết hạn sớm nhất trước, cùng hạn thì lô cũ trước, lô không hạn sau cùng; không đủ thì không trừ gì', () => {
    expect(usablePointLots(lots, T).map((l) => l.id)).toEqual(['som', 'cu', 'moi', 'khong-han']);
    expect(takePoints(lots, 45, T)).toEqual([{ lotId: 'som', points: '10' }, { lotId: 'cu', points: '20' }, { lotId: 'moi', points: '15' }]);
    expect(availablePoints(lots, T)).toBe('160');
    expect([takePoints(lots, 160, T)?.length, takePoints(lots, 161, T)]).toEqual([4, null]);
  });
  it('lô tới hạn mà còn điểm thì hết hạn đúng phần còn lại; hạn = lúc tích cộng số ngày, 0 ngày là không hết hạn', () => {
    expect(expiredPointLots([...lots, lot('het-sach', '0', T)], T)).toEqual([lot('het', '40', T)]);
    expect([pointExpiry(T, 30), pointExpiry(T, 0)]).toEqual(['2027-01-26T03:00:00.000Z', null]);
  });
  it('trả hàng: hoàn điểm theo tiền trả cộng dồn, trả hết thì hoàn đủ; trừ lô của đơn trước, không để âm', () => {
    const base = { lotId: 'don', earned: '100', saleTotal: '300000', now: T };
    const one = reversePoints([lot('som', '50', '2027-01-01T00:00:00.000Z'), lot('don', '100', null)], { ...base, returnedBefore: '0', refund: '100000' });
    expect(one).toEqual({ points: '33', takes: [{ lotId: 'don', points: '33' }], due: 33 });
    expect([['100000', '100000'], ['200000', '100000'], ['300000', '1']].map(([returnedBefore, refund]) => reversePoints([lot('don', '100', null)], { ...base, returnedBefore: returnedBefore!, refund: refund! }).due)).toEqual([33, 34, 0]);
    expect(reversePoints([lot('som', '5', '2027-01-01T00:00:00.000Z'), lot('het', '9', T), lot('don', '10', null)], { ...base, returnedBefore: '0', refund: '300000' }))
      .toEqual({ points: '15', takes: [{ lotId: 'don', points: '10' }, { lotId: 'som', points: '5' }], due: 100 });
  });
});
