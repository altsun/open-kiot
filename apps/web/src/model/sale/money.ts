// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 11:10 AM Johnny Chu - Chu Hoàng Anh] P3-2 — MODEL thuần: hiện và đọc số tiền trên màn bán. Chuỗi thập phân của máy chủ ⇄ chữ trên màn; cộng trừ bằng bigint của retail-kernel (không float).
//   Chỉ xem trước (tiền thối, phần còn thiếu); số chính thức là của máy chủ (ADR-0006 mục 4).
import { money, parseNum, qty } from '@bizcity/web-shell/format';
import { SCALE, fromScaled, toScaled } from '@open-kiot/retail-kernel';

export type Fmt = { locale?: string };
const M = (v: string) => toScaled(v, SCALE.money);
const S = (v: bigint) => fromScaled(v, SCALE.money);

export const showMoney = (v: string | null | undefined, f: Fmt = {}): string => (v === null || v === undefined ? '' : money(Number(v), { ...f, decimals: /\.\d*[1-9]/.test(v) }));
export const showQty = (v: string, f: Fmt = {}): string => qty(Number(v), f);

/** Chữ người dùng gõ ⇒ chuỗi thập phân không âm; trống hoặc không đọc được ⇒ null. */
export function readMoney(text: string, f: Fmt = {}): string | null {
  const n = parseNum(text, SCALE.money, f);
  return n === null || n < 0 || !Number.isSafeInteger(Math.trunc(n)) ? null : S(M(n.toFixed(SCALE.money)));
}
/** Số lượng bán là số nguyên: hợp đồng chưa có cờ ĐVT bán số lẻ, và OpenPOS mặc định tắt bán số lẻ (cartLogic.ts qtyForUnit). */
export function readQty(text: string, f: Fmt = {}): string | null {
  const n = parseNum(text, SCALE.qty, f);
  return n === null || n <= 0 || n > 1e9 || !Number.isInteger(n) ? null : String(n);
}

export const minus = (a: string, b: string): string => S(M(a) - M(b));
export const sum = (xs: readonly string[]): string => S(xs.reduce((t, x) => t + M(x), 0n));
export const sign = (a: string): -1 | 0 | 1 => { const v = M(a); return v < 0n ? -1 : v > 0n ? 1 : 0; };
export const abs = (a: string): string => a.replace(/^-/, '');

/** Gợi ý tiền khách đưa: đúng số, rồi làm tròn lên theo các bậc tiền (open-pos@104b3075:react/src/features/checkout/checkout.ts:175 quickCashAmounts). */
export function quickCash(total: string): string[] {
  const t = M(total);
  if (t <= 0n) return [];
  const out = new Set<bigint>([t]);
  for (const step of [10_000n, 50_000n, 100_000n, 200_000n, 500_000n]) {
    const s = step * 100n;
    out.add(((t + s - 1n) / s) * s);
  }
  return [...out].slice(0, 5).map(S);
}
export const sumQty = (xs: readonly string[]): string => fromScaled(xs.reduce((t, x) => t + toScaled(x, SCALE.qty), 0n), SCALE.qty);
