// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer kernel
// [2026-12-27 12:00 PM Johnny Chu - Chu Hoàng Anh] L2-HUY — đơn có phần QR chưa thấy tiền về (thuần, không SQL). Port open-ketoan@e387cf7f4:modules/pos/api/domain/order.ts:387-404, 610, 670
//   (phần QR không ghi thu tiền lúc bán, đơn chờ trả tiền), actions/order-qr-confirm.ts:36-46, actions/order-qr-renew.ts:36-43, actions/order-cancel.ts:30-34.
import { SCALE, fromScaled, toScaled } from './decimal.js';
import { SaleRuleError, type PaymentInput, type PaymentStatus } from './quote.js';

/** Hạn giữ mã QR; gia hạn được trong ngày bán. */
export const QR_HOLD_MS = 5 * 60_000;
export const QR_METHOD = 'QR';

export interface WaitingSplit { paidTotal: string; waiting: string; index: number; paymentStatus: PaymentStatus }
/** Tách phần QR chưa thu khỏi số đã thu. `offset` / nợ không đổi; tổng đơn = đã thu + chờ QR + nợ. */
export function splitWaiting(payments: readonly PaymentInput[], paidTotal: string): WaitingSplit {
  const index = payments.findIndex((p) => p.method === QR_METHOD);
  if (index < 0) throw new SaleRuleError('QR_WAIT_NO_PART', 'Đơn chờ chuyển khoản phải có phần trả bằng QR');
  const waiting = toScaled(payments[index]!.amount, SCALE.money), paid = toScaled(paidTotal, SCALE.money) - waiting;
  return { paidTotal: fromScaled(paid, SCALE.money), waiting: fromScaled(waiting, SCALE.money), index, paymentStatus: paid > 0n ? 'partially_paid' : 'unpaid' };
}

export type AwaitingRefusal = { kind: 'validation' | 'conflict'; code: string; message: string; details?: Record<string, unknown> };
interface AwaitingSale { status: string; saleNo: string; businessDate: string; today: string; waiting: string }

/** Tiền về: đúng số tiền; đơn đã huỷ thì không nhận; bấm tay chỉ trong ngày bán, ngân hàng báo có thì ngày nào cũng nhận (khách đã trả). */
export function refuseReceived(s: AwaitingSale, r: { source: 'bank' | 'manual'; amount: string }): AwaitingRefusal | null {
  if (s.status === 'voided') return { kind: 'conflict', code: 'SALE_VOIDED', message: `Đơn ${s.saleNo} đã huỷ — tiền về thì kế toán hoàn tay` };
  if (toScaled(r.amount, SCALE.money) !== toScaled(s.waiting, SCALE.money)) {
    return { kind: 'validation', code: 'PAYMENT_MISMATCH', message: `Số tiền ${r.amount} khác phần QR của đơn (${s.waiting})`, details: { expected: s.waiting, amount: r.amount } };
  }
  if (r.source === 'manual' && s.businessDate !== s.today) return expired(s, 'không xác nhận tay sau ngày bán');
  return null;
}

/** Mã mới: đơn còn chờ và còn trong ngày bán. */
export function refuseRenew(s: AwaitingSale): AwaitingRefusal | null {
  if (s.status === 'voided') return { kind: 'conflict', code: 'SALE_VOIDED', message: `Đơn ${s.saleNo} đã huỷ` };
  return s.businessDate === s.today ? null : expired(s, 'không tạo mã mới sau ngày bán, huỷ đơn và bán lại');
}
const expired = (s: AwaitingSale, why: string): AwaitingRefusal =>
  ({ kind: 'conflict', code: 'QR_EXPIRED', message: `Đơn ${s.saleNo} bán ngày ${s.businessDate} — ${why}`, details: { business_date: s.businessDate } });

/** Chỉ đơn còn chờ tiền QR mới huỷ được; đơn đã thu xong (kể cả đã trả một phần) thì lập phiếu trả. */
export function refuseCancel(status: string): AwaitingRefusal | null {
  return status === 'awaiting_payment' || status === 'voided' ? null
    : { kind: 'conflict', code: 'CANCEL_COMPLETED', message: 'Đơn đã thu tiền xong không huỷ được — khách trả hàng thì lập phiếu trả hàng' };
}
