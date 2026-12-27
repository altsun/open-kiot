// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer kernel
// [2026-12-27 01:09 PM Johnny Chu - Chu Hoàng Anh] L2-KM2 — đưa kết quả khuyến mại vào dòng đơn (open-pos features/promotions/pricing.ts priceTab): tiền giảm vào dòng bán, món rẻ nhất tách khỏi dòng bán, quà thành dòng giá 0.
import { divRound, fromScaled, toScaled } from '../decimal.js';
import type { QuoteLineInput } from '../quote.js';
import type { UseBundle } from './bundle-bill.js';
import type { PromoOutcome } from './types.js';

/** Một chương trình đã dùng ở một dòng đơn: khoản giảm, hoặc suất quà (`giftKey`). */
export interface PromoUse { lineKey: string; programId: string; code: string; name: string; viaCoupon: boolean; discount: string; giftKey: string; buySku: string;
  /** Số lượng tặng / được giảm theo ĐVT nhỏ nhất; combo theo bộ chỉ tính phần thuộc bộ. */
  qtyBase: string; bundles: UseBundle[] }
export interface PromoLineBase { lineKey: string; itemId: string; unit: string; unitRatio: string; unitPriceGross: string }

export function promoOrderLines(lines: readonly QuoteLineInput[], priced: ReadonlyMap<string, PromoLineBase>, outcome: PromoOutcome, itemIdOf: (sku: string) => string): { lines: QuoteLineInput[]; uses: PromoUse[] } {
  const uses: PromoUse[] = [], out: QuoteLineInput[] = [], program = new Map(outcome.applied.map((a) => [a.programId, a]));
  const use = (lineKey: string, programId: string, discount: string, qtyBase: string, bundles: UseBundle[] = [], giftKey = '', buySku = '') => {
    const a = program.get(programId)!;
    uses.push({ lineKey, programId, code: a.code, name: a.name, viaCoupon: a.viaCoupon, discount, giftKey, buySku, qtyBase, bundles });
  };
  const base = (qty: bigint, ratio: string) => fromScaled(divRound(qty * toScaled(ratio, 6), 1_000_000n), 4);
  const gifts = outcome.gifts.filter((g) => toScaled(g.qty, 4) > 0n);
  for (const l of lines) {
    const carved = gifts.filter((g) => g.sourceLineKey === l.lineKey).reduce((t, g) => t + toScaled(g.qty, 4), 0n), left = toScaled(l.qty, 4) - carved;
    if (left <= 0n) continue; // cả dòng thành quà
    // Phần còn bán có thể ít tiền hơn khoản giảm tính trên cả dòng: không giảm quá tiền phần còn bán
    let room = (toScaled(priced.get(l.lineKey)!.unitPriceGross, 2) * left) / 10_000n, taken = 0n;
    for (const p of outcome.lineDiscounts[l.lineKey]?.programs ?? []) {
      const want = toScaled(p.amount, 2), got = want < room ? want : room;
      if (got <= 0n) continue;
      room -= got; taken += got;
      const mine = outcome.bundles.flatMap((b) => (b.programId !== p.programId ? [] : b.parts.filter((x) => x.lineKey === l.lineKey).map((x): UseBundle => ({ code: b.code, name: b.name, times: b.times, qtyBase: x.qtyBase, amount: x.amount }))));
      const lot = outcome.lotParts?.find((x) => x.programId === p.programId && x.lineKey === l.lineKey), all = base(left, priced.get(l.lineKey)!.unitRatio);
      use(l.lineKey, p.programId, fromScaled(got, 2), mine.length ? fromScaled(mine.reduce((t, b) => t + toScaled(b.qtyBase, 4), 0n), 4) : lot && toScaled(lot.qtyBase, 4) < toScaled(all, 4) ? lot.qtyBase : all, mine);
    }
    out.push({ ...l, ...(carved > 0n ? { qty: fromScaled(left, 4) } : {}), ...(taken > 0n ? { discountGross: fromScaled(taken, 2) } : {}) });
  }
  gifts.forEach((g, i) => {
    const lineKey = `KM-${i + 1}`, source = g.sourceLineKey === undefined ? undefined : priced.get(g.sourceLineKey), unit = source?.unit ?? g.unit;
    out.push({ lineKey, itemId: source?.itemId ?? itemIdOf(g.sku), ...(unit === '' ? {} : { unit }), qty: g.qty, isGift: true });
    use(lineKey, g.programId, '0', base(toScaled(g.qty, 4), g.unitRatio), [], g.key, g.buySku);
  });
  return { lines: out, uses };
}
