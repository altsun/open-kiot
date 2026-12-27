// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer kernel
// [2026-12-28 02:06 AM Johnny Chu - Chu Hoàng Anh] L1-SO-LE — số lượng lẻ theo ĐVT, tính trên chuỗi thập phân. PORT open-pos@104b3075:react/packages/pos-core/src/units.ts:15-27, react/src/features/cart/cartLogic.ts:475.
import { SCALE, fromScaled, toScaled } from './decimal.js';

/** Số chữ số lẻ tối đa khi bán số lẻ. */
export const QTY_DECIMALS = 3;
/** Số chữ số lẻ được dùng cho ĐVT: được bán số lẻ thì 3, còn lại chỉ số nguyên. `allowed` đã gồm cả công tắc của cửa hàng. */
export const qtyDecimalsOf = (allowed: boolean | undefined): number => (allowed ? QTY_DECIMALS : 0);

/** Làm tròn XUỐNG tới `decimals` chữ số lẻ. */
export function floorQty(qty: string, decimals: number): string {
  const v = toScaled(qty, SCALE.qty), step = 10n ** BigInt(SCALE.qty - decimals);
  return fromScaled(v - (v % step), SCALE.qty);
}
/** Số lượng đã đúng số chữ số lẻ cho phép. */
export const qtyFits = (qty: string, decimals: number): boolean => toScaled(floorQty(qty, decimals), SCALE.qty) === toScaled(qty, SCALE.qty);
export const isWholeQty = (qty: string): boolean => qtyFits(qty, 0);

/** Số lượng khi dòng chuyển sang một ĐVT: ĐVT không bán số lẻ thì bỏ phần lẻ, tối thiểu 1. */
export function qtyForUnit(qty: string, allowed: boolean | undefined): string {
  if (allowed || isWholeQty(qty)) return qty;
  const n = floorQty(qty, 0);
  return n === '0' ? '1' : n;
}
