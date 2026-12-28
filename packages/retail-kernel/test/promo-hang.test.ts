// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer kernel
// [2026-12-28 01:43 AM Johnny Chu - Chu Hoàng Anh] L3-VIP-HANG — ưu đãi theo hạng thành viên, số tính tay theo open-pos@104b3075:react/packages/pos-core/src/promo/engine.ts:999-1025.
import { describe, expect, it } from 'vitest';
import { computePromotions, type MemberTierRule, type PromoInput, type PromoProgram } from '../src/index.js';

const vip = (rules: Omit<MemberTierRule, 'type'>[], over: Partial<PromoProgram> = {}): PromoProgram => ({ id: '1', code: 'VIP', name: 'Khách quen', kind: 'member_tier', active: true, autoApply: true, priority: 0, startAt: null, endAt: null, branches: [], allowStack: false, rules: rules.map((r) => ({ type: 'member_tier', ...r })), ...over });
const run = (p: PromoProgram, tier: string | undefined, over: Partial<PromoInput> = {}) => {
  const o = computePromotions({ programs: [p], coupons: ['VIP'], branch: 'CN1', now: { ms: 1_793_586_600_000, weekday: 1, time: '10:30', date: '2026-11-02' }, customer: { code: 'K1', ...(tier ? { tier } : {}) },
    lines: [{ key: 'a', sku: 'A', unit: 'Cái', unitRatio: '1', unitPrice: '100000', qty: '2' }, { key: 'b', sku: 'B', unit: 'Cái', unitRatio: '1', unitPrice: '50500', qty: '1' }], lookups: { unitRatio: () => '1', stock: () => undefined }, ...over });
  return { discount: o.applied[0]?.discount, points: o.applied[0]?.points, lines: Object.values(o.lineDiscounts).map((l) => l.total), error: o.couponErrors.VIP?.code, rows: o.rows.length };
};

describe('ưu đãi theo hạng thành viên', () => {
  it('giảm phần trăm của tổng đơn cho đúng hạng, có trần, chia vào dòng theo thành tiền', () => {
    const p = vip([{ tier: 'vang', pct: '10', maxDiscount: '20000' }, { tier: 'bac', pct: '5' }]);
    expect([run(p, 'vang'), run(p, 'bac')]).toEqual([{ discount: '20000', points: undefined, lines: ['15968', '4032'], error: undefined, rows: 0 }, { discount: '12525', points: undefined, lines: ['10000', '2525'], error: undefined, rows: 0 }]);
  });
  it('không khai phần trăm: điểm = phần nghìn trọn của tổng đơn × hệ số, bỏ phần lẻ; tiền không đổi', () => {
    expect([run(vip([{ tier: 'vang', pointsMultiplier: '1.5' }]), 'vang'), run(vip([{ tier: 'vang' }]), 'vang')]).toMatchObject([{ discount: '0', points: 375, lines: [] }, { discount: '0', points: 250, lines: [] }]);
  });
  it('khách lẻ, khách hạng khác, đơn dưới 1.000 đồng: mã không áp được', () => {
    const p = vip([{ tier: 'vang' }]), nho = { lines: [{ key: 'a', sku: 'A', unit: 'Cái', unitRatio: '1', unitPrice: '999', qty: '1' }] };
    expect([run(p, undefined).error, run(p, 'bac').error, run(p, 'vang', nho).error]).toEqual(['COUPON_NOT_ELIGIBLE', 'COUPON_NOT_ELIGIBLE', 'COUPON_NOT_ELIGIBLE']);
  });
  it('không tự áp khi chưa nhập mã, dù chương trình bật tự áp', () => {
    expect(run(vip([{ tier: 'vang', pct: '10' }]), 'vang', { coupons: [] })).toMatchObject({ discount: undefined, lines: [], rows: 0 });
  });
  it('điều kiện hạng áp được cho mọi loại chương trình', () => {
    const p = vip([], { kind: 'percent', rules: [{ type: 'percent', sku: 'A', pct: '10' }], conditions: { memberTiers: ['vang', 'bac'] } });
    expect(['bac', 'moi', undefined].map((t) => run(p, t, { coupons: [] }).discount)).toEqual(['20000', undefined, undefined]);
  });
});
