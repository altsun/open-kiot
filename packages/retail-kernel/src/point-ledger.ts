// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer kernel
// [2026-12-27 04:36 PM Johnny Chu - Chu Hoàng Anh] L2-DIEM — sổ điểm theo lô (thuần): mỗi lần tích là một lô có hạn; trừ lô hết hạn sớm nhất trước; trả hàng hoàn lại điểm theo tiền trả. Theo open-pos react/packages/pos-core/src/loyalty/ledger.ts và open-ketoan@e387cf7f4:modules/loyalty/api/domain/settle.ts (planReverse).
import { fromScaled, toScaled } from './decimal.js';

export interface PointLot { id: string; earnedAt: string; expiresAt: string | null; remaining: string }
export interface PointTake { lotId: string; points: string }

const s2 = (v: string) => toScaled(v, 2), DAY = 86_400_000;

/** Hạn dùng của lần tích; 0 ngày = không hết hạn. */
export const pointExpiry = (at: string, days: number): string | null => (days > 0 ? new Date(Date.parse(at) + days * DAY).toISOString() : null);

/** Lô còn dùng được, theo thứ tự trừ: hết hạn sớm nhất, không hạn sau cùng, cùng hạn thì lô cũ trước. */
export function usablePointLots(lots: readonly PointLot[], now: string): PointLot[] {
  return lots.filter((l) => s2(l.remaining) > 0n && (l.expiresAt === null || l.expiresAt > now))
    .sort((a, b) => (a.expiresAt ?? '9999').localeCompare(b.expiresAt ?? '9999') || a.earnedAt.localeCompare(b.earnedAt));
}
export const availablePoints = (lots: readonly PointLot[], now: string): string => fromScaled(usablePointLots(lots, now).reduce((t, l) => t + s2(l.remaining), 0n), 2);

function take(lots: readonly PointLot[], points: bigint): { takes: PointTake[]; left: bigint } {
  const takes: PointTake[] = [];
  let left = points;
  for (const l of lots) {
    if (left <= 0n) break;
    const r = s2(l.remaining), n = r < left ? r : left;
    takes.push({ lotId: l.id, points: fromScaled(n, 2) });
    left -= n;
  }
  return { takes, left };
}

/** Trừ điểm để đổi; không đủ ⇒ null, không trừ gì. */
export function takePoints(lots: readonly PointLot[], points: number, now: string): PointTake[] | null {
  const r = take(usablePointLots(lots, now), BigInt(points) * 100n);
  return r.left > 0n ? null : r.takes;
}

/** Lô đã quá hạn mà còn điểm: mỗi lô một dòng hết hạn đúng phần còn lại. */
export const expiredPointLots = (lots: readonly PointLot[], now: string): PointLot[] => lots.filter((l) => s2(l.remaining) > 0n && l.expiresAt !== null && l.expiresAt <= now);

export interface ReversePlan { points: string; takes: PointTake[]; due: number }
/**
 * Hoàn điểm khi trả hàng: điểm đã tích × tiền trả cộng dồn / tổng đơn, làm tròn xuống, trừ phần các phiếu trước đã hoàn. Trừ lô của chính đơn trước,
 * rồi lô khác theo thứ tự hết hạn. Khách đã tiêu bớt điểm thì trừ hết phần còn, không để số dư âm.
 */
export function reversePoints(lots: readonly PointLot[], i: { lotId: string; earned: string; saleTotal: string; returnedBefore: string; refund: string; now: string }): ReversePlan {
  const total = s2(i.saleTotal), earned = s2(i.earned) / 100n;
  const share = (paid: bigint) => (total <= 0n ? 0n : (earned * (paid < total ? paid : total)) / total);
  const due = share(s2(i.returnedBefore) + s2(i.refund)) - share(s2(i.returnedBefore));
  const own = lots.filter((l) => l.id === i.lotId && s2(l.remaining) > 0n);
  const r = take([...own, ...usablePointLots(lots, i.now).filter((l) => l.id !== i.lotId)], due * 100n);
  return { points: fromScaled(due * 100n - r.left, 2), takes: r.takes, due: Number(due) };
}
