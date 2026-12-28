// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer kernel
// [2026-12-28 01:33 AM Johnny Chu - Chu Hoàng Anh] L3-VOUCHER-GIAY — voucher giấy có mệnh giá: thu theo tờ, số tiền là bội số mệnh giá. Port open-pos@104b3075:react/packages/pos-core/src/split.ts:47-117 (toggleSplitRow, splitRowError, validateSplitParts).
import { fromScaled, SCALE, toScaled } from './decimal.js';
import { SaleRuleError } from './quote.js';

export interface PaperVoucherType { code: string; name: string; /** Số đồng của một tờ. */ denomination: string }
const M = (v: string) => toScaled(v, SCALE.money), S = (v: bigint) => fromScaled(v, SCALE.money);

/** Tick một loại voucher giấy: số tờ tối đa còn vừa phần thiếu, và số tiền của số tờ đó. */
export function paperFill(missing: string, denomination: string): { count: number; amount: string } {
  const m = M(missing), d = M(denomination), n = d > 0n && m > 0n ? m / d : 0n;
  return { count: Number(n), amount: S(n * d) };
}

export type PaperIssue = { code: 'none' } | { code: 'multiple'; /** Bội số gần nhất phía dưới. */ nearest: string };
/** Số tiền gõ tay của một loại: ít nhất một tờ, đúng bội số mệnh giá; null = được. */
export function paperIssue(amount: string, denomination: string): PaperIssue | null {
  const a = M(amount), d = M(denomination);
  if (a <= 0n) return { code: 'none' };
  return a % d === 0n ? null : { code: 'multiple', nearest: S((a / d) * d) };
}

/** Máy chủ kiểm một phần thu bằng voucher giấy: đúng bội số và số tờ máy bán gửi phải khớp số tiền. */
export function checkPaper(type: PaperVoucherType, amount: string, count: number): void {
  const e = paperIssue(amount, type.denomination);
  if (e?.code === 'none') throw new SaleRuleError('VOUCHER_DENOMINATION', `${type.name}: cần ít nhất 1 tờ ${type.denomination}đ`);
  if (e) throw new SaleRuleError('VOUCHER_DENOMINATION', `${type.name}: số tiền phải là bội số của ${type.denomination}đ, gần nhất là ${e.nearest}đ`);
  if (M(amount) !== M(type.denomination) * BigInt(count)) throw new SaleRuleError('VOUCHER_COUNT', `${type.name}: ${count} tờ không khớp số tiền ${amount}đ`);
}
