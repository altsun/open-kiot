// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer kernel
// [2026-12-27 12:29 PM Johnny Chu - Chu Hoàng Anh] L2-KM1 — số học của khuyến mại bằng bigint và chia một khoản tiền theo trọng số (open-pos promo/apply.ts allocateAcrossKeys, engine.ts allocateDiscountLines)
import { divRound, toScaled } from '../decimal.js';

/** Tiền trung gian giữ 12 số lẻ, số lượng theo ĐVT nhỏ nhất giữ 10 (số lượng 4 × tỉ lệ 6). Chỉ làm tròn đồng ở khoản giảm của từng chương trình. */
export const AMT = 12, QTY = 10;
export const AMT_ONE = 10n ** BigInt(AMT), QTY_ONE = 10n ** BigInt(QTY);
/** Sai số cho phép 1e-9 khi so phần chia không hết (như bản gốc). */
export const AMT_EPS = 1000n, QTY_EPS = 10n;

export const amt = (v: string): bigint => toScaled(v, 2) * 10n ** 10n;
export const baseQty = (qty: string, ratio: string): bigint => toScaled(qty, 4) * toScaled(ratio, 6);
export const ratioQty = (ratio: string): bigint => toScaled(ratio, 6) * 10n ** 4n;
export const pctOf = (a: bigint, pct: string): bigint => divRound(a * toScaled(pct, 4), 1_000_000n);
export const roundDong = (a: bigint): bigint => divRound(a, AMT_ONE);
export const cmp = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);
export const min = (a: bigint, b: bigint): bigint => (a < b ? a : b);

/**
 * Chia `target` đồng theo trọng số: phần nguyên trước, mỗi đồng dư cho phần lẻ lớn nhất → trọng số lớn → khoá nhỏ.
 * Tổng các phần luôn đúng bằng `target`. So phần lẻ bằng số dư nguyên nên không lệch vì số thực.
 */
export function allocate(entries: readonly { key: string; weight: bigint }[], target: bigint): Map<string, bigint> {
  const list = entries.filter((e) => e.key !== '' && e.weight > 0n);
  const sum = list.reduce((t, e) => t + e.weight, 0n);
  if (target <= 0n || sum <= 0n) return new Map();
  const parts = list.map((e) => ({ ...e, part: (target * e.weight) / sum, rest: (target * e.weight) % sum }));
  let left = target - parts.reduce((t, p) => t + p.part, 0n);
  parts.sort((a, b) => (a.rest !== b.rest ? (b.rest > a.rest ? 1 : -1) : a.weight !== b.weight ? (b.weight > a.weight ? 1 : -1) : cmp(a.key, b.key)));
  for (const p of parts) { if (left <= 0n) break; p.part += 1n; left -= 1n; }
  return new Map(parts.filter((p) => p.part > 0n).map((p) => [p.key, p.part]));
}
