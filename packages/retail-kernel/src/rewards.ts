// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer kernel
// [2026-12-27 05:21 PM Johnny Chu - Chu Hoàng Anh] L2-DOI-DIEM — đổi điểm lấy quà hoặc voucher (thuần): phần thưởng khách chọn được theo hạng, đơn tối thiểu, thời hạn; số điểm cần; lý do không đổi được. Theo open-ketoan@e387cf7f4:modules/loyalty/api/domain/{engine,redeem}.ts (rewardsForCustomer, quoteRedeem).
import { toScaled } from './decimal.js';
import { runningPolicies, tiersOf, type PointPolicy, type PointTier } from './points.js';
import type { VoucherValue } from './voucher.js';

export interface PointReward {
  code: string; name: string; active: boolean; start_at: string | null; end_at: string | null;
  /** Điểm cần để đổi; `tier_points` ghi đè theo mã hạng. */
  points: number; tier_points: Readonly<Record<string, number>>;
  /** Mã hạng thấp nhất được đổi; rỗng = mọi hạng. */
  min_tier: string;
  /** gift: mặt hàng tặng theo đơn vị nhỏ nhất. voucher: `qty` là số voucher phát mỗi lần đổi. */
  item_id: string; qty: number;
  discount_type: VoucherValue['type']; discount_value: string; max_discount: string;
  /** Đơn tối thiểu để DÙNG voucher; số ngày dùng, 0 = không hết hạn. */
  min_order: string; use_days: number;
}
export type RewardPolicy = PointPolicy & { rewards: readonly PointReward[] };
export interface RewardChoice { key: string; policy: string; kind: 'gift' | 'voucher'; points: number; canRedeem: boolean; reward: PointReward }
export interface RewardInput { branch: string; now: number; /** Tổng đơn sau khuyến mại. */ total: string; tier: PointTier; available: string }
export type RedeemProblem = { code: 'REDEEM_OFF' | 'REWARD_UNAVAILABLE' | 'REWARD_TIER' | 'POINTS_MIN' | 'POINTS_SHORT'; key: string; need: number };

const s2 = (v: string) => toScaled(v, 2), pts = (n: number) => BigInt(n) * 100n;

/** Hạng yêu cầu không còn trong danh sách thì coi như không yêu cầu. */
function tierAtLeast(tiers: readonly PointTier[], have: string, need: string): boolean {
  const order = tiersOf(tiers).map((t) => t.key), n = order.indexOf(need);
  return n < 0 || order.indexOf(have) >= n;
}

function choicesFor(policies: readonly RewardPolicy[], i: RewardInput, fits: (r: PointReward) => boolean): RewardChoice[] {
  return runningPolicies(policies, i.branch, i.now).filter((p) => (p.kind === 'gift' || p.kind === 'voucher') && s2(i.total) >= s2(p.min_order)).flatMap((p) => p.rewards
    .filter((r) => r.active && (!r.start_at || Date.parse(r.start_at) <= i.now) && (!r.end_at || Date.parse(r.end_at) >= i.now) && fits(r))
    .map((r) => ({ key: `${p.code}.${r.code}`, policy: p.code, kind: p.kind as RewardChoice['kind'], points: r.tier_points[i.tier.key] ?? r.points, reward: r }))
    .filter((c) => c.points > 0).map((c) => ({ ...c, canRedeem: s2(i.available) >= pts(c.points) })));
}
/** Phần thưởng khách ở hạng này chọn được cho đơn này. */
export const rewardChoices = (policies: readonly RewardPolicy[], tiers: readonly PointTier[], i: RewardInput): RewardChoice[] => choicesFor(policies, i, (r) => tierAtLeast(tiers, i.tier.key, r.min_tier));

export interface RedeemQuote { rewards: RewardChoice[]; points: number; choices: RewardChoice[]; problems: RedeemProblem[] }
/** `keys` = phần thưởng khách chọn; đổi hai lần một phần thưởng thì khoá lặp hai lần. */
export function quoteRedeem(program: { settings: { redeem: boolean; min_redeem: number }; tiers: readonly PointTier[]; policies: readonly RewardPolicy[] }, keys: readonly string[], i: RewardInput): RedeemQuote {
  const choices = program.settings.redeem ? rewardChoices(program.policies, program.tiers, i) : [], rewards: RewardChoice[] = [], problems: RedeemProblem[] = [];
  if (keys.length && !program.settings.redeem) return { rewards, points: 0, choices, problems: [{ code: 'REDEEM_OFF', key: '', need: 0 }] };
  for (const key of keys) {
    const c = choices.find((x) => x.key === key);
    if (c) rewards.push(c);
    else problems.push({ code: choicesFor(program.policies, i, () => true).some((x) => x.key === key) ? 'REWARD_TIER' : 'REWARD_UNAVAILABLE', key, need: 0 });
  }
  const points = rewards.reduce((t, r) => t + r.points, 0), have = s2(i.available);
  if (points > 0 && have < pts(program.settings.min_redeem)) problems.push({ code: 'POINTS_MIN', key: '', need: program.settings.min_redeem });
  if (pts(points) > have) problems.push({ code: 'POINTS_SHORT', key: '', need: points });
  return { rewards, points, choices, problems };
}
