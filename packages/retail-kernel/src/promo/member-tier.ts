// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer kernel
// [2026-12-28 01:41 AM Johnny Chu - Chu Hoàng Anh] L3-VIP-HANG — ưu đãi theo hạng thành viên kiểu cũ của POS (loại 7): giảm phần trăm có trần; không giảm thì ra số điểm theo hệ số (open-pos promo/engine.ts:999-1025). Chỉ áp khi nhập mã, như mã giảm giá.
import { toScaled } from '../decimal.js';
import { AMT_ONE, amt, min, pctOf } from './calc.js';
import type { MemberTierRule } from './types.js';

/** `cartTotal` là tổng cả đơn trước khuyến mại. Khách không có hạng, hoặc hạng không khai trong chương trình ⇒ cả hai bằng 0. */
export function memberTier(rules: readonly MemberTierRule[], tier: string | undefined, cartTotal: bigint): { discount: bigint; points: number } {
  let discount = 0n, points = 0n;
  for (const r of tier ? rules.filter((x) => x.tier === tier) : []) {
    const raw = pctOf(cartTotal, r.pct ?? '0'), cap = amt(r.maxDiscount ?? '0');
    discount += cap > 0n ? min(raw, cap) : raw;
    points += (cartTotal / (1000n * AMT_ONE)) * toScaled(r.pointsMultiplier ?? '1', 4) / 10_000n;
  }
  return { discount, points: discount > 0n ? 0 : Number(points) };
}
