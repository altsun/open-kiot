// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer kernel
// [[2026-12-27 02:28 PM Johnny Chu - Chu Hoàng Anh] L2-KM3 Johnny Chu - Chu Hoàng Anh] L2-KM3 — combo giá cố định theo bộ (NT-BH-144): port evaluateComboV2 của open-ketoan rule-contracts/sale-promo-v2.ts, vector V1–V7, B2–B5 giữ nguyên số.
//   Bộ xét theo thứ tự khai; hàng đã vào bộ trước không dùng lại; tiền giảm chia về dòng hàng thật nên combo không phải mặt hàng.
import { divRound, toScaled } from '../decimal.js';
import { amt, baseQty, cmp, min, ratioQty, roundDong } from './calc.js';
import type { BundleRule, PromoLine, PromoLookups } from './types.js';

export interface BundlePart { lineKey: string; sku: string; base: bigint; amount: bigint }
export interface BundleHit { code: string; name: string; times: bigint; discount: bigint; parts: BundlePart[] }

/** Trần khuyến mại của cả bộ khi chương trình không khai (NĐ81). */
const LEGAL_CAP_PCT = '50';

/** Phần nguyên trước, đồng dư cho dòng tiền lớn nhất rồi khoá nhỏ — khác `allocate` (dư theo phần lẻ), theo đúng `distribute` của Kế toán. */
function distribute(total: bigint, parts: readonly { key: string; gross: bigint }[]): Map<string, bigint> {
  const sum = parts.reduce((t, p) => t + p.gross, 0n), out = new Map(parts.map((p) => [p.key, (total * p.gross) / sum]));
  let rest = total - [...out.values()].reduce((t, v) => t + v, 0n);
  for (const p of [...parts].sort((a, b) => (a.gross !== b.gross ? (b.gross > a.gross ? 1 : -1) : cmp(a.key, b.key)))) {
    const add = min(p.gross - out.get(p.key)!, rest);
    out.set(p.key, out.get(p.key)! + add);
    rest -= add;
  }
  return out;
}

const grouped = (n: bigint) => n.toString().replace(/\B(?=(\d{3})+$)/g, '.');
/** Số lượng kiểu Việt Nam, tối đa 4 số lẻ. */
function qtyText(base: bigint, ratio: bigint): string {
  const v = divRound(base * 10_000n, ratio), frac = (v % 10_000n).toString().padStart(4, '0').replace(/0+$/, '');
  return grouped(v / 10_000n) + (frac ? `,${frac}` : '');
}

interface Need { sku: string; unit: string | undefined; ratio: bigint; base: bigint }
/** Thành phần của bộ quy về ĐVT nhỏ nhất; có thành phần không giải được ĐVT thì bỏ cả bộ. */
function needsOf(r: BundleRule, lk: PromoLookups): Need[] | null {
  const out = r.items.map((i): Need | null => {
    const ratio = lk.unitRatio(i.sku, i.unit);
    return ratio === null ? null : { sku: i.sku, unit: i.unit, ratio: ratioQty(ratio), base: baseQty(i.qty, ratio) };
  });
  return out.some((n) => n === null || n.base <= 0n) ? null : (out as Need[]);
}

export function evaluateBundles(rules: readonly BundleRule[], lines: readonly PromoLine[], lk: PromoLookups, capPct: string | null = LEGAL_CAP_PCT): { hits: BundleHit[]; reasons: string[] } {
  const left = new Map(lines.map((l) => [l.key, baseQty(l.qty, l.unitRatio)])), full = new Map(left), eaten = new Map<string, string[]>();
  const hits: BundleHit[] = [], reasons: string[] = [];
  const sumOf = (m: ReadonlyMap<string, bigint>, sku: string) => lines.reduce((t, l) => (l.sku === sku ? t + m.get(l.key)! : t), 0n);
  const missing = (n: Need): string => {
    const have = sumOf(left, n.sku), info = lk.describe?.(n.sku), unit = (n.unit ?? info?.unit ?? '').toLocaleLowerCase('vi-VN');
    const text = `${qtyText(n.base - have, n.ratio)}${unit ? ` ${unit}` : ''} ${info?.name ?? n.sku}`, by = sumOf(full, n.sku) > have ? [...new Set(eaten.get(n.sku) ?? [])] : [];
    return by.length ? `${text} (đã vào bộ ${by.join(', ')})` : text;
  };
  for (const b of rules) {
    const needs = needsOf(b, lk);
    if (!needs) continue;
    let times = needs.map((n) => sumOf(left, n.sku) / n.base).reduce(min);
    if (b.maxTimes !== undefined) times = min(times, BigInt(b.maxTimes));
    if (times <= 0n) {
      if (needs.some((n) => sumOf(left, n.sku) > 0n)) reasons.push(`Thiếu ${needs.filter((n) => sumOf(left, n.sku) < n.base).map(missing).join(', ')} để thành bộ ${b.name}`);
      continue;
    }
    const take = new Map<string, bigint>();
    for (const n of needs) {
      let need = n.base * times;
      for (const l of lines) {
        if (l.sku !== n.sku || need <= 0n) continue;
        const got = min(left.get(l.key)! - (take.get(l.key) ?? 0n), need);
        if (got > 0n) { take.set(l.key, (take.get(l.key) ?? 0n) + got); need -= got; }
      }
    }
    const parts = lines.filter((l) => take.has(l.key)).map((l) => ({ key: l.key, sku: l.sku, base: take.get(l.key)!, gross: divRound(toScaled(l.unitPrice, 2) * take.get(l.key)!, 100n * ratioQty(l.unitRatio)) }));
    const retail = parts.reduce((t, p) => t + p.gross, 0n), price = roundDong(amt(b.price) * times), want = retail - price;
    if (want <= 0n) { reasons.push(`${b.name}: giá bộ ${grouped(price / times)} không thấp hơn giá lẻ ${grouped(divRound(retail, times))}`); continue; }
    // Trần xét trên cả bộ, không theo từng dòng: giảm dưới trần thì khách trả đúng giá bộ.
    const discount = capPct === null ? want : min(want, (retail * toScaled(capPct, 4)) / 1_000_000n);
    if (discount <= 0n) continue;
    const share = distribute(discount, parts);
    for (const p of parts) left.set(p.key, left.get(p.key)! - p.base);
    for (const n of needs) eaten.set(n.sku, [...(eaten.get(n.sku) ?? []), b.name]);
    hits.push({ code: b.code, name: b.name, times, discount, parts: parts.map((p) => ({ lineKey: p.key, sku: p.sku, base: p.base, amount: share.get(p.key)! })) });
  }
  return { hits, reasons };
}
