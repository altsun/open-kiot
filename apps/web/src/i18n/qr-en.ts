// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 12:33 PM Johnny Chu - Chu Hoàng Anh] L1-QR — bank transfer and order status strings, English (same keys as qr-vi.ts).
import type { qrVi } from './qr-vi';

export const qrEn: Record<keyof typeof qrVi, string> = {
  qr_title: 'Bank transfer for order {no}', qr_part: 'Transfer part {amount} of {total}.', qr_hint: 'The customer must keep the transfer note as is. The order completes when the money arrives.',
  qr_amount: 'Amount', qr_content: 'Transfer note', qr_waiting: 'Waiting for the money… {time} left', qr_expired: 'The code has expired. Renew it, or press Paid if the money has arrived.',
 qr_paid: 'Paid', qr_paid_hint: 'Press only after seeing the money in the account. The user and time are recorded.',
  qr_note: 'Confirmation note', qr_note_ph: 'Example: transaction seen at 14:05', qr_not_yet: 'Not yet', qr_confirm: 'Confirm money received', qr_confirming: 'Confirming…', qr_renew: 'Renew code', qr_cancel: 'Cancel order',
  qr_cancel_denied: 'Only a manager can cancel an order', qr_cancel_title: 'Cancel order {no}?', qr_cancel_text: 'The goods held for this order go back to stock.', qr_cancel_refund: 'The goods go back to stock. Return {amount} already collected to the customer.',
  qr_left_open: 'Order {no} is still awaiting the transfer; reopen it from Orders.', qr_cancelled: 'Order {no} was cancelled and the goods are back in stock.', qr_cancelled_refund: 'Order {no} was cancelled and the goods are back in stock. Return {amount} to the customer.', qr_open: 'Reopen QR',
  o_status_all: 'All statuses', next_sale: 'Sell again', next_sale_for: 'Sell again to {name}', next_sale_hint: 'Pick this customer and go back to the sale screen', next_none: 'Walk-in order, no customer to carry over',
  next_found: 'Customer {no} selected.', next_new: 'No profile for {no} yet, using the name on the order for now.', next_unsure: 'The customer profile could not be read, using the name and phone of {no} for now.',
  next_busy: 'The open tab is still awaiting confirmation, so the customer was not changed. Open another tab and pick the customer again.', o_state: 'Status', o_items: 'Items', o_staff: 'Staff', o_unpaid: 'Owed', o_qr_wait: 'Awaiting transfer', o_void_reason: 'Cancel reason',
  'state.completed': 'Completed', 'state.awaiting_payment': 'Awaiting QR', 'state.cancelled': 'Cancelled',
  'err.QR_EXPIRED': 'The sale date of this order has passed', 'err.QR_EXPIRED.hint': 'Cancel the order and sell again; late money is reported by the gateway.', 'err.SALE_VOIDED': 'This order was cancelled', 'err.CANCEL_COMPLETED': 'A paid order cannot be cancelled', 'err.CANCEL_COMPLETED.hint': 'Create a return instead.',
  qr_not_set: '(QR account not set up)', qr_off_pay: '{why}. Pick another method or open "QR and receipt setup".',
  clock_slow: 'The server clock is {n} min behind this computer: ask support to fix the clock (NTP). QR codes expire by server time.',
  clock_fast: 'The server clock is {n} min ahead of this computer: ask support to fix the clock (NTP). QR codes expire by server time.',
};
