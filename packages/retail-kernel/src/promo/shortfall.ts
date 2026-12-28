// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer kernel
// [2026-12-28 03:35 AM Johnny Chu - Chu Hoàng Anh] L1-LY-DO-QUA — quà chương trình cho mà đơn tặng ít hơn, kèm lý do. ADAPT open-pos@104b3075:react/src/features/checkout/checkout.ts (isLoweredGift, shortfallReason, giftEntitlementsOf)
import { fromScaled, toScaled } from '../decimal.js';
import type { PromoGift } from './types.js';

/** Cùng trần với lý do giảm tay. */
export const GIFT_REASON_MAX = 200;
const Q = (v: string) => toScaled(v, 4);
/** Máy tự hạ thì tự ghi lý do; chữ của POS. */
const AUTO = { limit: 'Hết hạn mức chương trình', stock: 'Tồn quà không đủ', pool: 'Kho quà chung không đủ' } as const;

export interface GiftShortfall { programId: string; sku: string; unit: string; entitled: string; given: string; reason: string }
/**
 * Mỗi chương trình × mã quà × ĐVT bị tặng thiếu một dòng, hạ về 0 vẫn có. `missing` = suất quà thu ngân tự hạ mà chưa ghi lý do;
 * quà hết hạn mức chương trình thì không hỏi.
 */
export function giftShortfalls(gifts: readonly PromoGift[], lowered: Readonly<Record<string, number>>, reasons: Readonly<Record<string, string>>): { rows: GiftShortfall[]; missing: PromoGift[] } {
  const sum = new Map<string, { programId: string; sku: string; unit: string; entitled: bigint; given: bigint; why: Set<string> }>(), missing: PromoGift[] = [];
  for (const g of gifts) {
    const id = JSON.stringify([g.programId, g.sku, g.unit]), e = sum.get(id) ?? { programId: g.programId, sku: g.sku, unit: g.unit, entitled: 0n, given: 0n, why: new Set<string>() };
    const short = Q(g.qty) < Q(g.entitled), typed = (reasons[g.key] ?? '').trim(), byHand = lowered[g.key];
    e.entitled += Q(g.entitled);
    e.given += Q(g.qty);
    if (short && (typed || g.cut)) e.why.add(typed || AUTO[g.cut!]);
    if (short && !typed && g.cut !== 'limit' && byHand !== undefined && BigInt(Math.max(0, Math.floor(byHand))) * 10_000n < Q(g.entitled)) missing.push(g);
    sum.set(id, e);
  }
  return { missing, rows: [...sum.values()].filter((e) => e.given < e.entitled).map((e) => ({ programId: e.programId, sku: e.sku, unit: e.unit, entitled: fromScaled(e.entitled, 4), given: fromScaled(e.given, 4), reason: [...e.why].join('; ').slice(0, GIFT_REASON_MAX) })) };
}
