// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer kernel
// [2026-12-28 01:49 AM Johnny Chu - Chu Hoàng Anh] L2-SHIP — tiền ship thu hộ: khách trả cùng đơn nhưng không phải tiền hàng, không lên hoá đơn. Port open-ketoan@e387cf7f4:modules/pos/api/domain/order.ts:355-361, 415-460 (splitShip): cắt khỏi phần thu của đơn, tiền mặt trước rồi theo thứ tự.
import { fromScaled, SCALE, toScaled } from './decimal.js';
import { SaleRuleError, settlePayments, type PaymentInput } from './quote.js';

export interface ShipPart { method: string; amount: string; /** Chỉ có khi cả khoản tiền mặt là tiền ship. */ tendered?: string }
export interface ShipSplit<P> { payments: P[]; ship: ShipPart[]; /** Tiền thối của cả lần thu. */ change: string }
const M = (v: string) => toScaled(v, SCALE.money), S = (v: bigint) => fromScaled(v, SCALE.money);
/** Trần như phí giao hàng của Kế toán. */
export const SHIP_MAX = 100_000_000;
/** Tiền đã cầm: tiền mặt, chuyển khoản, thẻ, và QR đã thấy về. Voucher và QR còn chờ thì không. */
const HELD = ['TM', 'CK', 'POS', 'QR'];

/** `payments` là toàn bộ khách trả, gồm tiền ship. Trả phần của đơn hàng và phần tiền ship. */
export function splitShip<P extends PaymentInput>(payments: readonly P[], ship: string, o: { qrWait: boolean; debt?: string }): ShipSplit<P> {
  const need = M(ship);
  if (need <= 0n || need % 100n !== 0n || need > BigInt(SHIP_MAX) * 100n) throw new SaleRuleError('SHIP_AMOUNT', 'Tiền ship phải là số đồng nguyên lớn hơn 0, tối đa 100.000.000đ');
  // kiểm từng khoản như đơn thường, trước khi cắt: khoản bị cắt hết sẽ không còn qua phép kiểm của đơn
  const change = settlePayments(S(payments.reduce((t, p) => t + M(p.amount), 0n)), payments).change;
  if (M(change) > 0n && M(o.debt ?? '0') > 0n) throw new SaleRuleError('DEBT_MISMATCH', 'Ghi nợ thì tiền khách đưa + nợ phải bằng số phải trả, không có tiền thối');
  const usable = payments.flatMap((p, i) => (HELD.includes(p.method) && !(o.qrWait && p.method === 'QR') ? [i] : []));
  const order = [...usable.filter((i) => payments[i]!.method === 'TM'), ...usable.filter((i) => payments[i]!.method !== 'TM')];
  const cut = new Map<number, bigint>(), out: ShipPart[] = [];
  let left = need;
  for (const i of order) {
    if (left === 0n) break;
    const p = payments[i]!, a = M(p.amount), n = a < left ? a : left;
    cut.set(i, n);
    out.push({ method: p.method, amount: S(n), ...(n === a && p.tendered !== undefined ? { tendered: p.tendered } : {}) });
    left -= n;
  }
  if (left > 0n) throw new SaleRuleError('SHIP_NOT_COLLECTED', `Tiền ship ${S(need)}đ phải thu ngay bằng tiền mặt, chuyển khoản hoặc thẻ: không ghi nợ, không chờ QR, không dùng voucher`);
  const rest = payments.flatMap((p, i) => {
    const n = cut.get(i) ?? 0n, a = M(p.amount) - n;
    if (n === 0n) return [p];
    return a === 0n ? [] : [{ ...p, amount: S(a), ...(p.tendered !== undefined ? { tendered: S(M(p.tendered) - n) } : {}) }];
  });
  return { payments: rest, ship: out, change };
}
