// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 05:09 PM Johnny Chu - Chu Hoàng Anh] L1-TIEN-SHIP — MODEL thuần: tiền ship khách trả của một hoá đơn. PORT open-pos@104b3075:react/src/features/cart/cartLogic.ts:150 (shipCollectAmount, setShip); shop trả ship thì để trống ô này.
//   Tiền giữ hộ: cộng vào Khách phải trả, không vào tổng đơn, hoá đơn, khuyến mại, điểm (retail.ship-collect R01).
import { SHIP_MAX } from '@open-kiot/retail-kernel';
import { isLocked, type CartState, type CartTab, type Env } from './cart';
import type { PaymentPart } from './attempt';
import { minus, sign, sum } from './money';

/** Tiền ship được thu của hoá đơn: công tắc tắt hoặc đổi hàng thì "0". */
export const shipOf = (t: Pick<CartTab, 'ship' | 'exchange'>, on: boolean): string => (on && !t.exchange && t.ship ? t.ship : '0');

export function setShip(s: CartState, id: string, amount: string, env: Env): CartState {
  return { ...s, tabs: s.tabs.map((t) => { if (t.id !== id || isLocked(t)) return t; const { ship: _old, ...rest } = t; return { ...rest, ...(sign(amount) > 0 ? { ship: amount } : {}), touchedAt: env.now }; }) };
}
/** Chữ trong ô ⇒ số đồng nguyên: chỉ lấy chữ số, quá trần thì về trần. */
export function readShip(text: string): string {
  const v = BigInt(text.replace(/\D/g, '') || '0');
  return String(v > BigInt(SHIP_MAX) ? SHIP_MAX : v);
}
/** Ship phải thu ngay bằng tiền đã cầm: voucher và QR chờ tiền không trả được phần này. Trả về phần còn thiếu, "0" = đủ. */
export function shipShort(parts: readonly Pick<PaymentPart, 'method' | 'amount'>[], ship: string): string {
  const left = minus(ship, sum(parts.filter((p) => ['TM', 'CK', 'POS'].includes(p.method)).map((p) => p.amount)));
  return sign(left) > 0 ? left : '0';
}
