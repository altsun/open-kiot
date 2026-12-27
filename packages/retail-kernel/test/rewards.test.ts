// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer kernel
// [2026-12-27 05:21 PM Johnny Chu - Chu Hoàng Anh] L2-DOI-DIEM — đổi điểm và voucher đổi điểm (thuần).
import { describe, expect, it } from 'vitest';
import { addDiscount, quoteRedeem, voucherBlock, voucherFace, voucherOnLines, type PointReward, type RewardPolicy } from '../src/index.js';

const QUA = (o: Partial<PointReward> = {}): PointReward => ({ code: 'Q1', name: 'Cốc', active: true, start_at: null, end_at: null, points: 100, tier_points: {}, min_tier: '', item_id: 'I1', qty: 1,
  discount_type: 'amount', discount_value: '0', max_discount: '0', min_order: '0', use_days: 0, ...o });
const CS = (o: Partial<RewardPolicy> = {}): RewardPolicy => ({ code: 'DOI', title: 'Đổi quà', kind: 'gift', active: true, priority: 100, start_at: null, end_at: null, branches: [], min_order: '0', max_points: 0, keep_days: 0,
  earn_rate: '1', earn_unit: '1000', multiplier: '2', items: [], levels: [], rewards: [QUA()], ...o });
const HANG = [{ key: 'bac', name: 'Bạc', min_points: 0, multiplier: '1' }, { key: 'vang', name: 'Vàng', min_points: 500, multiplier: '1' }];
const now = Date.parse('2026-12-27T10:00:00Z');
const hoi = (keys: string[], o: { policies?: RewardPolicy[]; tier?: number; available?: string; total?: string; redeem?: boolean; min_redeem?: number } = {}) =>
  quoteRedeem({ settings: { redeem: o.redeem ?? true, min_redeem: o.min_redeem ?? 0 }, tiers: HANG, policies: o.policies ?? [CS()] }, keys, { branch: 'CN1', now, total: o.total ?? '100000', tier: HANG[o.tier ?? 0]!, available: o.available ?? '250' });
const loi = (r: ReturnType<typeof hoi>) => r.problems.map((p) => [p.code, p.need]);

describe('L2-DOI-DIEM đổi điểm', () => {
  it('đủ điểm thì đổi được, đổi hai lần cộng điểm hai lần; thiếu điểm nói rõ cần bao nhiêu', () => {
    expect(hoi(['DOI.Q1'])).toMatchObject({ points: 100, problems: [], choices: [{ key: 'DOI.Q1', kind: 'gift', policy: 'DOI', points: 100, canRedeem: true }] });
    expect(hoi(['DOI.Q1', 'DOI.Q1'])).toMatchObject({ points: 200, problems: [] });
    expect(loi(hoi(['DOI.Q1', 'DOI.Q1', 'DOI.Q1']))).toEqual([['POINTS_SHORT', 300]]);
    expect(hoi([], { available: '99.99' }).choices[0]!.canRedeem).toBe(false);
    expect(loi(hoi(['DOI.Q1'], { min_redeem: 251 }))).toEqual([['POINTS_MIN', 251]]);
    expect(hoi(['DOI.Q1'], { min_redeem: 250 }).problems).toEqual([]);
  });

  it('điểm theo hạng ghi đè điểm gốc; chưa đủ hạng báo riêng; hạng đã bỏ khỏi danh sách thì ai cũng đổi được', () => {
    const p = [CS({ rewards: [QUA({ tier_points: { vang: 80 } }), QUA({ code: 'V', min_tier: 'vang' }), QUA({ code: 'CU', min_tier: 'kim' })] })];
    expect([hoi(['DOI.Q1'], { policies: p }).points, hoi(['DOI.Q1'], { policies: p, tier: 1 }).points]).toEqual([100, 80]);
    expect(loi(hoi(['DOI.V'], { policies: p }))).toEqual([['REWARD_TIER', 0]]);
    expect(hoi(['DOI.V'], { policies: p, tier: 1 }).problems).toEqual([]);
    expect(hoi(['DOI.CU'], { policies: p }).problems).toEqual([]);
  });

  it('tắt, hết hạn, chưa tới ngày, đơn chưa đủ, chương trình khác loại, 0 điểm: không đổi được; cửa hàng chưa bật thì không hiện gì', () => {
    const p = [CS({ min_order: '50000', rewards: [QUA({ active: false }), QUA({ code: 'HET', end_at: '2026-12-27T09:59:59Z' }), QUA({ code: 'CHUA', start_at: '2026-12-27T10:00:01Z' }), QUA({ code: 'KO', points: 0 }), QUA({ code: 'OK', start_at: '2026-12-27T10:00:00Z', end_at: '2026-12-27T10:00:00Z' })] }), CS({ code: 'T', kind: 'amount' })];
    expect(hoi([], { policies: p, total: '50000' }).choices.map((c) => c.key)).toEqual(['DOI.OK']);
    expect(hoi([], { policies: p, total: '49999' }).choices).toEqual([]);
    expect(loi(hoi(['DOI.HET', 'T.Q1'], { policies: p }))).toEqual([['REWARD_UNAVAILABLE', 0], ['REWARD_UNAVAILABLE', 0]]);
    expect(hoi(['DOI.Q1'], { redeem: false })).toMatchObject({ choices: [], points: 0, problems: [{ code: 'REDEEM_OFF' }] });
  });
});

describe('L2-DOI-DIEM voucher đổi điểm', () => {
  const D = (a: number, b: number, c: number) => [a, b, c].map((g, i) => ({ lineKey: String(i + 1), sku: `S${i + 1}`, gross: String(g) }));
  it('mức giảm: tiền cố định, hoặc phần trăm tròn nửa lên rồi kẹp mức tối đa', () => {
    expect([voucherFace({ type: 'amount', value: '20000', max: '0' }, '5000'), voucherFace({ type: 'percent', value: '10', max: '0' }, '99995'), voucherFace({ type: 'percent', value: '12.5', max: '0' }, '99996'),
      voucherFace({ type: 'percent', value: '10', max: '5000' }, '99995')]).toEqual(['20000', '10000', '12500', '5000']);
  });

  it('chia theo tiền dòng, tổng đúng bằng số đã giảm, đồng lẻ vào dòng nhiều tiền trước; lớn hơn tiền hàng thì chỉ giảm bằng tiền hàng', () => {
    const r = voucherOnLines('100', D(100, 300, 200))!;
    expect([r.amount, ...r.shares.values()]).toEqual(['100', '51', '33', '16']);
    expect([...r.shares.keys()]).toEqual(['2', '3', '1']);
    expect(voucherOnLines('9999', D(100, 0, 200))).toEqual({ amount: '300', shares: new Map([['3', '200'], ['1', '100']]) });
    expect(voucherOnLines('50', D(100, 300, 200), new Set(['S1']))).toEqual({ amount: '50', shares: new Map([['1', '50']]) });
    expect([voucherOnLines('50', D(0, 0, 0)), voucherOnLines('50', D(1, 2, 3), new Set())]).toEqual([null, null]);
    expect([addDiscount(undefined, '50'), addDiscount('1000.5', '50')]).toEqual(['50', '1050.5']);
  });

  it('chia ngẫu nhiên: tổng các dòng luôn đúng, không dòng nào giảm quá tiền của nó', () => {
    let x = 20261227;
    const rnd = (n: number) => { x = (x * 1103515245 + 12345) % 2147483648; return x % n; };
    for (let i = 0; i < 2000; i++) {
      const lines = Array.from({ length: 1 + rnd(8) }, (_, k) => ({ lineKey: String(k), sku: 'S', gross: String(rnd(3) ? rnd(500000) : rnd(4)) })), sum = lines.reduce((t, l) => t + Number(l.gross), 0), face = 1 + rnd(600000);
      const r = voucherOnLines(String(face), lines);
      if (!sum) { expect(r).toBeNull(); continue; }
      expect(Number(r!.amount)).toBe(Math.min(face, sum));
      expect([...r!.shares.values()].reduce((t, v) => t + Number(v), 0)).toBe(Number(r!.amount));
      for (const l of lines) expect(Number(r!.shares.get(l.lineKey) ?? 0)).toBeLessThanOrEqual(Number(l.gross));
    }
  });

  it('không dùng được: đã dùng, thu hồi, hết hạn, của khách khác, đơn chưa đủ', () => {
    const v = { status: 'active' as const, expiresAt: '2026-12-28T00:00:00.000Z', owner: '0977000001', minOrder: '100000' }, i = { customer: '0977000001' as string | undefined, total: '100000', now: '2026-12-27T00:00:00.000Z' };
    expect([voucherBlock(v, i), voucherBlock({ ...v, status: 'used' }, i), voucherBlock({ ...v, status: 'revoked' }, i), voucherBlock({ ...v, expiresAt: i.now }, i), voucherBlock(v, { ...i, customer: undefined }), voucherBlock(v, { ...i, total: '99999' })])
      .toEqual(['', 'VOUCHER_USED', 'VOUCHER_REVOKED', 'VOUCHER_EXPIRED', 'VOUCHER_NOT_OWNER', 'VOUCHER_MIN_ORDER']);
    expect(voucherBlock({ ...v, expiresAt: null, owner: '' }, { ...i, customer: undefined })).toBe('');
  });
});
