// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer kernel
// [2026-12-27 02:49 PM Johnny Chu - Chu Hoàng Anh] L2-KM4 — hạn mức số lượng quà / hàng được giảm của chương trình (NT-BH-088): số còn lại theo open-ketoan modules/pos/api/domain/promo-limits.ts,
//   kẹp dòng đơn theo open-pos features/promotions/promoLimits.ts. Đếm theo ĐVT nhỏ nhất; combo theo bộ kẹp TRỌN BỘ (NT-BH-144 B2).
import { divRound, fromScaled, toScaled } from '../decimal.js';
import type { QuoteLineInput } from '../quote.js';
import type { PromoUse } from './lines.js';

export type LimitKind = 'gift' | 'discountQty';
/** Không khai = không giới hạn. `shops` là mức riêng của cửa hàng, thắng `perShop`. */
export interface LimitPart { total?: string; perShop?: string; shops?: Readonly<Record<string, string>> }
export type PromoLimits = Partial<Record<LimitKind, LimitPart>>;
export type Remaining = Record<LimitKind, string | null>;
export interface LimitCut { programId: string; kind: LimitKind; applied: string }

const Q = (v: string) => toScaled(v, 4), WHOLE = 10_000n;
const min = (a: bigint, b: bigint) => (a < b ? a : b);

/** Còn lại = số nhỏ hơn giữa phần còn của cả chương trình và của cửa hàng, bỏ phần lẻ, không âm; null = không giới hạn. */
export function remainingOf(part: LimitPart | undefined, branch: string, used: { total: string; shop: string }): string | null {
  const shop = part?.shops?.[branch] ?? part?.perShop, left: bigint[] = [];
  if (part?.total !== undefined) left.push(Q(part.total) - Q(used.total));
  if (shop !== undefined) left.push(Q(shop) - Q(used.shop));
  if (!left.length) return null;
  const v = left.reduce(min);
  return fromScaled(v > 0n ? (v / WHOLE) * WHOLE : 0n, 4);
}

/** Quà "món rẻ nhất" tách từ chính dòng bán nên không tính vào hạn mức quà. */
export const countsAsGift = (u: Pick<PromoUse, 'giftKey'>): boolean => u.giftKey !== '' && !u.giftKey.startsWith('cheapest:');

/** Số bộ được giữ của từng bộ: xét theo thứ tự gặp trên đơn, bộ không đủ phần còn lại thì bỏ cả bộ. */
function keepWhole(uses: readonly PromoUse[], remaining: bigint): Map<string, bigint> {
  const need = new Map<string, { times: bigint; base: bigint }>(), keep = new Map<string, bigint>();
  for (const b of uses.flatMap((u) => u.bundles)) {
    const n = need.get(b.code) ?? { times: BigInt(b.times), base: 0n };
    need.set(b.code, { ...n, base: n.base + Q(b.qtyBase) });
  }
  let left = remaining;
  for (const [code, n] of need) {
    const each = n.base / n.times, times = min(n.times, left / each);
    keep.set(code, times);
    left -= times * each;
  }
  return keep;
}

function cutBundles(u: PromoUse, keep: ReadonlyMap<string, bigint>): PromoUse {
  const bundles = u.bundles.flatMap((b) => {
    const k = keep.get(b.code)!, n = BigInt(b.times);
    return k <= 0n ? [] : k === n ? [b] : [{ ...b, times: Number(k), qtyBase: fromScaled((Q(b.qtyBase) * k) / n, 4), amount: divRound(BigInt(b.amount) * k, n).toString() }];
  });
  const lost = u.bundles.reduce((t, b) => t + BigInt(b.amount), 0n) - bundles.reduce((t, b) => t + BigInt(b.amount), 0n), left = toScaled(u.discount, 2) - lost * 100n;
  return { ...u, bundles, discount: fromScaled(left > 0n ? left : 0n, 2), qtyBase: fromScaled(bundles.reduce((t, b) => t + Q(b.qtyBase), 0n), 4) };
}

/**
 * Kẹp đơn sau khuyến mại theo phần còn lại, cộng dồn mọi dòng: quà hạ về phần còn (đơn vị quà nguyên), hàng chỉ phần còn lại được giảm với tiền chia theo tỉ lệ.
 * Dòng hết phần thì về giá thường và không mang chương trình; dòng quà về 0 thì bỏ.
 */
export function applyPromoLimits(order: { lines: QuoteLineInput[]; uses: PromoUse[] }, ratioOf: (l: QuoteLineInput) => string, remaining: ReadonlyMap<string, Remaining>): { lines: QuoteLineInput[]; uses: PromoUse[]; cuts: LimitCut[] } {
  const used = new Map<string, bigint>(), cut = new Set<string>(), line = new Map(order.lines.map((l) => [l.lineKey, { ...l }]));
  const id = (u: PromoUse, kind: LimitKind) => JSON.stringify([u.programId, kind]);
  const whole = new Map<string, Map<string, bigint>>();
  for (const [programId, r] of remaining) {
    const mine = order.uses.filter((u) => u.programId === programId && u.bundles.length > 0);
    if (r.discountQty !== null && mine.length) whole.set(programId, keepWhole(mine, Q(r.discountQty)));
  }
  const uses = order.uses.flatMap((u): PromoUse[] => {
    const kind: LimitKind = u.giftKey === '' ? 'discountQty' : 'gift', rest = remaining.get(u.programId)?.[kind] ?? null;
    if (rest === null || (kind === 'gift' && !countsAsGift(u))) return [u];
    const key = id(u, kind), before = used.get(key) ?? 0n, room = Q(rest) - before, base = Q(u.qtyBase), l = line.get(u.lineKey)!;
    let next: PromoUse;
    if (kind === 'gift') {
      const ratio = toScaled(ratioOf(l), 6), qty = min(Q(l.qty), ((room * 1_000_000n) / ratio / WHOLE) * WHOLE);
      l.qty = fromScaled(qty, 4);
      next = { ...u, qtyBase: fromScaled(divRound(qty * ratio, 1_000_000n), 4) };
      if (qty <= 0n) line.delete(u.lineKey);
    } else {
      const allowed = min(base, room);
      next = u.bundles.length ? cutBundles(u, whole.get(u.programId)!)
        : allowed >= base ? u : { ...u, qtyBase: fromScaled(allowed, 4), discount: divRound(toScaled(u.discount, 2) * allowed, base * 100n).toString() };
      const left = toScaled(l.discountGross ?? '0', 2) - toScaled(u.discount, 2) + toScaled(next.discount, 2);
      if (left > 0n) l.discountGross = fromScaled(left, 2); else delete l.discountGross;
    }
    used.set(key, before + Q(next.qtyBase));
    if (next.qtyBase !== u.qtyBase) cut.add(key);
    return Q(next.qtyBase) > 0n && (kind === 'gift' || toScaled(next.discount, 2) > 0n) ? [next] : [];
  });
  return { lines: order.lines.flatMap((l) => line.get(l.lineKey) ?? []), uses,
    cuts: [...cut].map((key) => { const [programId, kind] = JSON.parse(key) as [string, LimitKind]; return { programId, kind, applied: fromScaled(used.get(key)!, 4) }; }) };
}

/** Câu cho thu ngân, theo lời của POS. */
export function limitNote(code: string, c: LimitCut, dropped: boolean): string {
  if (dropped) return `Chương trình ${code} hết hạn mức, không áp cho đơn này`;
  return c.kind === 'gift' ? `Chương trình ${code} hết hạn mức, còn tặng ${c.applied}` : `Chương trình ${code} hết hạn mức, còn giảm ${c.applied} sản phẩm (phần còn lại giá thường)`;
}

/** Ngân sách chỉ cảnh báo, không chặn bán: từ 80% là sắp hết, quá 100% là vượt; ngân sách 0 mà đã dùng là vượt. */
export function budgetLevel(used: string, budget: string | undefined): '' | 'near' | 'over' {
  if (budget === undefined) return '';
  const u = toScaled(used, 2), b = toScaled(budget, 2);
  return u > b ? 'over' : b > 0n && u * 10n >= b * 8n ? 'near' : '';
}
