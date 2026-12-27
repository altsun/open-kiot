// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer kernel
// [2026-12-27 04:36 PM Johnny Chu - Chu Hoàng Anh] L2-DIEM — điểm thành viên: hạng và điểm tích của một đơn (thuần). Theo open-pos react/packages/pos-core/src/loyalty/engine.ts và open-ketoan@e387cf7f4:modules/loyalty/api/domain/{engine,settle}.ts.
//   Điểm từng chương trình: nhân hệ số hạng (tròn 2 số lẻ) → làm tròn xuống số nguyên → kẹp mức tối đa → rồi mới cộng (NT-BH-059).
import { divRound, fromScaled, SCALE, toScaled } from './decimal.js';

export interface PointTier { key: string; name: string; min_points: number; multiplier: string }
/** amount: theo tiền · item: theo mã hàng · multiply: nhân điểm · bonus: thưởng theo mức đơn. */
export type EarnKind = 'amount' | 'item' | 'multiply' | 'bonus';
export interface PointPolicy {
  code: string; title: string; kind: string; active: boolean; priority: number; start_at: string | null; end_at: string | null;
  /** Rỗng = mọi chi nhánh. */
  branches: readonly string[];
  min_order: string; max_points: number;
  /** Số ngày giữ điểm; 0 = không hết hạn. */
  keep_days: number;
  earn_rate: string; earn_unit: string; multiplier: string;
  items: readonly { item_id: string; points: string }[];
  levels: readonly { min_amount: string; points: number }[];
}
export interface PointProgram { settings: { earn: boolean; tier_multiplier: boolean }; tiers: readonly PointTier[]; policies: readonly PointPolicy[] }
export interface EarnInput {
  branch: string; now: number;
  /** Tổng đơn sau giảm giá. */
  total: string;
  totalEarned: string;
  /** Hàng mua (không gồm quà), số lượng theo đơn vị nhỏ nhất. */
  items: readonly { itemId: string; qtyBase: string }[];
}
export interface EarnResult { points: number; multiplier: string; tier: PointTier; keepDays: number; details: { code: string; title: string; points: number }[] }

const MEMBER: PointTier = { key: 'member', name: 'Thành viên', min_points: 0, multiplier: '1' };
const s2 = (v: string) => toScaled(v, 2);

/** Hạng theo điểm tối thiểu tăng dần; chưa khai hạng nào thì có "Thành viên". */
export const tiersOf = (tiers: readonly PointTier[]): PointTier[] => (tiers.length ? [...tiers].sort((a, b) => a.min_points - b.min_points) : [MEMBER]);

/** Hạng theo TỔNG điểm đã tích, không theo số dư. */
export function tierOf(tiers: readonly PointTier[], totalEarned: string): { tier: PointTier; next: PointTier | null; toNext: string } {
  const list = tiersOf(tiers), earned = s2(totalEarned);
  let i = 0;
  list.forEach((t, k) => { if (earned >= BigInt(t.min_points) * 100n) i = k; });
  const next = list[i + 1] ?? null;
  return { tier: list[i]!, next, toNext: next ? fromScaled(BigInt(next.min_points) * 100n - earned, 2) : '0' };
}

/** Chương trình đang chạy ở chi nhánh, đúng thứ tự ưu tiên. */
export const runningPolicies = <P extends PointPolicy>(all: readonly P[], branch: string, now: number): P[] => all
  .filter((p) => p.active && (!p.start_at || Date.parse(p.start_at) <= now) && (!p.end_at || Date.parse(p.end_at) >= now) && (!p.branches.length || p.branches.includes(branch)))
  .sort((a, b) => a.priority - b.priority || (a.code < b.code ? -1 : 1));

/** Điểm thô của một chương trình, thang 2 số lẻ. */
function rawPoints(p: PointPolicy, i: EarnInput, total: bigint): bigint {
  const steps = () => { const unit = s2(p.earn_unit); return unit > 0n ? total / unit : 0n; };
  if (p.kind === 'amount') return steps() * s2(p.earn_rate);
  if (p.kind === 'multiply') return (steps() * s2(p.earn_rate) * (s2(p.multiplier) - 100n)) / 100n;
  if (p.kind === 'item') {
    const whole = (q: string) => toScaled(q, SCALE.qty) / 10n ** BigInt(SCALE.qty);
    return p.items.reduce((t, r) => t + i.items.reduce((n, l) => (l.itemId === r.item_id ? n + whole(l.qtyBase) : n), 0n) * s2(r.points), 0n);
  }
  // mức sau ghi đè mức trước
  return p.levels.reduce((t, l) => (l.points > 0 && total >= s2(l.min_amount) ? BigInt(l.points) * 100n : t), 0n);
}

/** Điểm một đơn sẽ tích. Hạng tính theo tổng điểm đã tích trước đơn này. */
export function earnPoints(program: PointProgram, i: EarnInput): EarnResult {
  const { tier } = tierOf(program.tiers, i.totalEarned);
  const multiplier = program.settings.tier_multiplier ? tier.multiplier : '1', by = s2(multiplier), total = s2(i.total);
  const out: EarnResult = { points: 0, multiplier, tier, keepDays: 0, details: [] };
  if (!program.settings.earn || total < 0n) return out;
  let forever = false;
  for (const p of runningPolicies(program.policies, i.branch, i.now)) {
    if (total < s2(p.min_order)) continue;
    let raw = rawPoints(p, i, total);
    if (by > 100n && p.kind !== 'multiply') raw = divRound(raw * by, 100n);
    let points = Number(raw / 100n);
    if (p.max_points > 0) points = Math.min(points, p.max_points);
    if (points <= 0) continue;
    out.points += points;
    out.details.push({ code: p.code, title: p.title, points });
    if (p.keep_days <= 0) forever = true;
    out.keepDays = Math.max(out.keepDays, p.keep_days);
  }
  return forever ? { ...out, keepDays: 0 } : out;
}
