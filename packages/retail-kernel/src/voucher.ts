// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer kernel
// [2026-12-27 05:21 PM Johnny Chu - Chu Hoàng Anh] L2-DOI-DIEM — tiền giảm của voucher trên một đơn và cách chia vào dòng (thuần). Theo open-ketoan@e387cf7f4:modules/loyalty/api/domain/redeem.ts (voucherDiscount) và modules/pos/api/domain/order.ts:277-292; tính bằng số nguyên thay cho số thực.
import { divRound, fromScaled, toScaled } from './decimal.js';

/** value: tiền giảm (amount) hoặc phần trăm (percent); max: mức giảm tối đa của voucher phần trăm, '0' = không giới hạn. */
export interface VoucherValue { type: 'amount' | 'percent'; value: string; max: string }
export interface VoucherLine { lineKey: string; sku: string; /** Tiền dòng gồm thuế sau các khoản giảm trước. */ gross: string }

const s2 = (v: string) => toScaled(v, 2), DONG = 100n;

/** Tiền giảm danh nghĩa, tròn đồng: phần trăm tính trên `base` rồi kẹp mức tối đa. */
export function voucherFace(v: VoucherValue, base: string): string {
  if (v.type === 'amount') return fromScaled(divRound(s2(v.value), DONG) * DONG, 2);
  const raw = divRound(s2(base) * s2(v.value), 10_000n * DONG) * DONG, max = s2(v.max);
  return fromScaled(max > 0n && raw > max ? max : raw, 2);
}

/**
 * Chia `face` vào các dòng hợp lệ theo tỉ lệ tiền dòng, tròn đồng, tổng đúng bằng số đã giảm; đồng lẻ dồn vào dòng nhiều tiền trước.
 * Voucher lớn hơn tiền hàng thì chỉ giảm bằng tiền hàng, phần thừa không trả lại. Không có dòng nào nhận được ⇒ null.
 */
export function voucherOnLines(face: string, lines: readonly VoucherLine[], skus: ReadonlySet<string> | null = null): { amount: string; shares: Map<string, string> } | null {
  const room = lines.filter((l) => skus === null || skus.has(l.sku)).map((l) => ({ key: l.lineKey, gross: s2(l.gross) / DONG })).filter((l) => l.gross > 0n);
  const all = room.reduce((t, l) => t + l.gross, 0n), want = s2(face) / DONG, amount = want < all ? want : all;
  if (amount <= 0n) return null;
  const cut = room.map((l) => ({ ...l, share: (amount * l.gross) / all })).sort((a, b) => (a.gross === b.gross ? 0 : a.gross > b.gross ? -1 : 1));
  let left = amount - cut.reduce((t, l) => t + l.share, 0n);
  for (const l of cut) if (left > 0n && l.share < l.gross) { l.share += 1n; left -= 1n; }
  return { amount: fromScaled(amount * DONG, 2), shares: new Map(cut.filter((l) => l.share > 0n).map((l) => [l.key, fromScaled(l.share * DONG, 2)])) };
}

export const addDiscount = (discount: string | undefined, share: string): string => fromScaled(s2(discount ?? '0') + s2(share), 2);

export type VoucherBlock = 'VOUCHER_USED' | 'VOUCHER_REVOKED' | 'VOUCHER_EXPIRED' | 'VOUCHER_NOT_OWNER' | 'VOUCHER_MIN_ORDER';
export interface VoucherState { status: 'active' | 'used' | 'revoked'; expiresAt: string | null; owner: string; minOrder: string }
/** Voucher dùng được cho đơn này không; '' = được. `total` = tiền hàng trước khi trừ voucher. */
export function voucherBlock(v: VoucherState, i: { customer: string | undefined; total: string; now: string }): VoucherBlock | '' {
  if (v.status !== 'active') return v.status === 'used' ? 'VOUCHER_USED' : 'VOUCHER_REVOKED';
  if (v.expiresAt !== null && v.expiresAt <= i.now) return 'VOUCHER_EXPIRED';
  if (v.owner !== '' && v.owner !== i.customer) return 'VOUCHER_NOT_OWNER';
  return s2(i.total) < s2(v.minOrder) ? 'VOUCHER_MIN_ORDER' : '';
}
