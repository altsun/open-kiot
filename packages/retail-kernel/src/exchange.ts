// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer kernel
// [2026-12-27 11:39 AM Johnny Chu - Chu Hoàng Anh] L2-DH — tiền của một lần đổi hàng (thuần). Port open-ketoan@e387cf7f4:modules/pos/api/domain/order.ts:339-343, 384-388, 434 và
//   open-pos@104b3075:react/src/features/checkout/useCheckout.ts:223-238: đơn mới phải bằng hoặc cao hơn tiền hàng trả; đối trừ đúng bằng tiền hàng trả;
//   khách trả phần chênh, có thể ghi nợ phần chênh. Tiền hàng trả tính ở returns.ts.
import { SCALE, fromScaled, toScaled } from './decimal.js';
import { SaleRuleError, settlePayments, type PaymentInput, type Settlement } from './quote.js';

export interface ExchangeSettlement extends Settlement { offset: string }

/** Khớp tiền đơn mới của đổi hàng: đối trừ + đã thu + còn nợ = tổng đơn mới. */
export function settleExchange(total: string, credit: string, payments: readonly PaymentInput[], debt = '0'): ExchangeSettlement {
  const t = toScaled(total, SCALE.money), c = toScaled(credit, SCALE.money);
  if (c < 0n) throw new SaleRuleError('EXCHANGE_CREDIT_INVALID', 'Tiền hàng trả không được âm');
  if (t < c) {
    throw new SaleRuleError('EXCHANGE_LOWER', `Đổi hàng phải bằng hoặc cao hơn giá trị hàng trả (${fromScaled(c, SCALE.money)}); đơn mới ${fromScaled(t, SCALE.money)}. Trường hợp đặc biệt: hoàn tiền rồi bán đơn mới`);
  }
  if (payments.length === 1 && payments[0]!.method === 'QR') throw new SaleRuleError('EXCHANGE_NO_QR', 'Đổi hàng: phần chênh trả bằng tiền mặt hoặc nhiều hình thức, không dùng riêng QR');
  const s = settlePayments(fromScaled(t - c, SCALE.money), payments, debt);
  // đã đối trừ thì đơn không còn là "chưa trả gì"
  return { ...s, offset: fromScaled(c, SCALE.money), paymentStatus: s.paymentStatus === 'unpaid' && c > 0n ? 'partially_paid' : s.paymentStatus };
}
