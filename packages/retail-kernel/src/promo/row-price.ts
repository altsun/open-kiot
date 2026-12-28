// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer kernel
// [2026-12-28 04:14 AM Johnny Chu - Chu Hoàng Anh] L1-BANG-KM — giá hiện ở bảng khuyến mại: giá bán của dòng hàng và giá sau khi trừ phần giảm của chương trình, tròn đồng (open-pos@104b3075:react/src/features/promotions/promoTable.ts:143).
import { divRound, fromScaled, toScaled } from '../decimal.js';
import { lineTotal } from './evaluate.js';
import type { PromoLine } from './types.js';

/** `discount` = tiền giảm của chương trình cho cả mã hàng. Mã nằm ở nhiều dòng thì lấy ĐVT và giá của dòng đầu, phần giảm chia theo tiền. */
export function rowPrice(sku: string, discount: bigint, lines: readonly PromoLine[]): { unit: string; listPrice: string; promoPrice: string } | null {
  const mine = lines.filter((l) => l.sku === sku), first = mine[0], total = mine.reduce((t, l) => t + lineTotal(l), 0n);
  if (!first || total <= 0n) return null;
  const list = toScaled(first.unitPrice, 2), left = total > discount ? total - discount : 0n;
  return { unit: first.unit, listPrice: first.unitPrice, promoPrice: fromScaled(divRound(list * left, total * 100n) * 100n, 2) };
}
