// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-31 09:09 PM Johnny Chu - Chu Hoàng Anh] L1-MAT-MANG-3 — chốt ca khi còn đơn mất mạng chưa gửi.
// [2026-12-27 12:58 PM Johnny Chu - Chu Hoàng Anh] L1-CA — shift strings, English (same keys as shift-vi.ts).
import type { shiftVi } from './shift-vi';

export const shiftEn: Record<keyof typeof shiftVi, string> = {
  shift_screen: 'Shift', shift_open_title: 'Open shift', shift_close_title: 'Close shift', shift_loading: 'Loading the shift…', shift_failed: 'Could not load the shift',
  shift_open_hint: 'No shift is open at this counter. Count the cash in the drawer, then open the shift.', shift_opening: 'Opening cash', shift_open: 'Open shift', shift_later: 'Later', shift_click: 'Click to open or close the shift',
  shift_opened: 'Shift opened at {time}', shift_orders: 'Orders', shift_revenue: 'Sales', shift_cash_sales: 'Cash sales', shift_refunds: 'Cash refunds ({n})', shift_debt: 'On credit ({n} orders)', shift_expected: 'Expected in drawer',
  'err.SHIP_COLLECT_OFF': 'Shipping collection is off', 'err.SHIP_COLLECT_OFF.hint': 'Remove shipping from the order, or ask a manager to turn it on in Settings.', 'err.SHIP_AMOUNT': 'Invalid shipping amount', 'err.SHIP_NOT_COLLECTED': 'Shipping must be paid now', 'err.SHIP_NOT_COLLECTED.hint': 'Take cash, transfer or card: no credit, no pending QR, no voucher.', 'err.EXCHANGE_NO_SHIP': 'No shipping on an exchange',
  shift_stock_excel: 'Stock to Excel', shift_transfer: 'Cash transferred out ({n} slips)', shift_ship: 'Of which shipping', ship_collected: 'Shipping collected',
  shift_no_order: 'No orders in this shift yet.', shift_denom: 'Note', shift_sheets: 'Count', shift_sheets_of: 'Count of {denom}', shift_other: 'Other small change', shift_counted: 'Cash counted',
  shift_uncounted: 'Drawer not counted', shift_match: 'Drawer matches', shift_short: 'Short {amount}', shift_over: 'Over {amount}', shift_bad: 'Some cells cannot be read; check the counts and small change.',
  shift_must_count: 'Count the drawer by note (enter 0 in Other small change when it is empty).', shift_blocked: '{n} unfinished items in this shift:', shift_blocked_hint: 'Finish them before closing. To close anyway, write the reason below.',
  shift_unsure: '{n} orders were sent but their result is unknown (total {total}). This shift may be missing them: press Resend on the sale screen first, or write the reason below to close anyway.',
  shift_carry: 'Carried to the next shift (does not block closing):', shift_held: '{n} unpaid tabs are still held on this machine', shift_note: 'Note', shift_reason: 'Reason for closing anyway (required)', shift_need_reason: 'There are unfinished items: write the reason for closing anyway.',
  shift_owed: '{n} offline sales are not sent yet (total {total}).', shift_owed_hint: 'This shift does not count them; closing now leaves the drawer over by their cash. Send them first, or write the reason below to close anyway. Do not clear browser data or change machines until they are sent.', shift_owed_send: 'Send now', shift_owed_reason: 'Offline sales are not sent yet: send them first, or write a reason (3 characters or more).',
  'err.OFFLINE_PENDING_CHANGED': 'The unsent offline sales have just changed', 'err.OFFLINE_PENDING_CHANGED.hint': 'Check the shift figures, then close again.',
  shift_close: 'Close shift', shift_force: 'Close anyway', shift_closed: 'Shift closed at {time}.', shift_forced: 'Closed with unfinished items: {note}', shift_noted: 'Note: {note}', shift_print: 'Print shift slip', shift_print_failed: 'The shift slip was not printed. Check the printer, then print again.', shift_new: 'Open a new shift',
  'err.SHIFT_BLOCKED': 'This shift has unfinished items', 'err.SHIFT_BLOCKED.hint': 'Finish them, or write a reason and close.', 'err.CASH_COUNT_INVALID': 'The cash count has an invalid number',
};
