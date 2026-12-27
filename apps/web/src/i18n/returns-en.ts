// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 01:50 PM Johnny Chu - Chu Hoàng Anh] L1-TRA — returns strings, English (same keys as returns-vi.ts).
import type { returnsVi } from './returns-vi';

export const returnsEn: Record<keyof typeof returnsVi, string> = {
  returns: 'Returns', return_more: 'Return more', return_find: 'Return / exchange', return_loading: 'Loading returns…', return_failed: 'Could not load the returns', return_none: 'No returns in this range.',
  return_cut: 'This range has many returns; only the latest {n} are loaded. Narrow the dates to see them all.', return_count: '{n} returns', return_no: 'Return no.', return_sale: 'Original order', return_items: 'Items', return_date: 'Date', return_late_tag: 'late',
  return_title: 'Return for order {no}', return_paid: 'order total {amount}', return_deadline: 'return by {date}', return_sold: 'Sold', return_before: 'Returned', return_now: 'Return now', return_money: 'Refund',
  return_qty_of: 'Return {name}', return_out: 'None left', return_gift_too: 'gift goes back too', return_by: 'Refund by', return_reason: 'Reason', return_refund: 'Refund to customer', return_submit: 'Confirm return', return_sending: 'Sending…', return_done: '{no} saved, refund',
  return_need_qty: 'Choose the quantity to return.', return_need_reason: 'Enter the reason.', return_need_approval: 'Past the return date: write the approval reason.', return_late: 'Past the return date, approval reason', return_all_done: 'Everything in this order has been returned.',
  return_denied: 'This account cannot create returns; ask a manager.', return_late_denied: 'Past the return date: ask someone who can approve late returns.', return_blocked_voided: 'This order was cancelled and cannot be returned.', return_blocked_awaiting_payment: 'This order is still waiting for a transfer and cannot be returned yet.',
  'method.DOI_TRU': 'Offset (exchange)',
  'err.SALE_NOT_RETURNABLE': 'This order was cancelled or is still waiting for payment, so it cannot be returned', 'err.RETURN_EXPIRED': 'Past the return date', 'err.RETURN_EXPIRED.hint': 'Ask someone who can approve late returns to create it with a reason.', 'err.RETURN_APPROVAL_NOTE': 'Past the return date: write the approval reason',
  'err.RETURN_REASON': 'Enter the reason', 'err.RETURN_EMPTY': 'Choose the quantity to return', 'err.RETURN_QTY': 'More than what can still be returned', 'err.RETURN_QTY.hint': 'It may have just been returned on another machine: close this box and open it again.', 'err.RETURN_GIFT_REQUIRED': 'Returning everything bought means the gift goes back too',
};
