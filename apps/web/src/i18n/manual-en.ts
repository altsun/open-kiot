// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 12:13 PM Johnny Chu - Chu Hoàng Anh] L1-KHACH — customer, credit sale, manual discount and gift strings, English (same keys as manual-vi.ts).
import type { manualVi } from './manual-vi';

export const manualEn: Record<keyof typeof manualVi, string> = {
  customer_label: 'Customer', customer_ph: 'Customer name or phone... (F4)', customer_drop: 'Remove customer (walk-in)', customer_wipe: 'Clear search', customers_found: 'Customers found',
  customer_none: 'No matching customer.', customer_new: '+ New customer', customer_need_phone: 'Type the full 10-digit phone number to add a customer', customer_new_name: 'No customer with phone {phone}; new customer name',
  customer_use_new: 'Use new customer', customer_code: 'Code', customer_name: 'Name', customer_is_new: 'New customer', customer_walk_code: 'WALK-IN', customer_walk_name: 'Walk-in customer',
  owe_rest: 'Put the missing {amount} on credit', owe_title: 'On credit {amount}', owe_who: 'Customer', owe_name: 'Customer name', owe_phone: 'Phone', owe_confirm: 'Sell on credit (Enter)',
  owe_note: 'Collect {amount} in cash; the rest goes to the customer account.',
  expiry_col: 'Expiry', gift_why: 'Reason: {reason}', stock_hint: 'Stock in the shop\'s selling warehouse, gift warehouse not included. The stock ledger and stock report list each warehouse.',
  discount_pct: 'Disc. (%)', discount_of: 'Discount amount {name}', discount_pct_of: 'Discount % {name}', tag_manual: 'MANUAL', tag_gift: 'GIFT',
  manual_denied: 'This account may not give manual discounts or gifts', save: 'Save',
  reason_title: 'Discount reason: {name}', reason: 'Reason (required)', reason_ph: 'E.g. VIP customer, store opening, damaged stock…',
  gs_title: 'Move to gift stock', gs_intro: 'Creates a stock transfer inside the branch: taken from the sale warehouse and added to the gift warehouse at once.', gs_from: 'From sale warehouse {kho}, {n} in stock', gs_to: 'To gift warehouse {kho}, {n} in stock', gs_note_default: 'Moved to gift stock from the counter',
  gs_qty: 'Quantity must be more than 0.', gs_over: 'The sale warehouse only has {n}; you cannot move more than that.', gs_done: 'Moved {qty} {unit} {sku} to gift stock, transfer {no}.', gs_stock: 'Gift stock', gs_issue: 'The branch gift warehouse is set up wrongly, so gifts are blocked: {why}.',
  gift_title: 'Add a manual gift', gift_hint: 'A zero-price line that still takes stock. A reason is required.', gift_item: 'Gift item', gift_search_ph: 'Code or name, then Enter', gift_pick: 'Choose the gift item.',
  gift_qty_label: 'Quantity', gift_qty: 'Quantity must be a whole number above 0.', gift_reason_label: 'Gift reason (required)', gift_reason: 'Enter the gift reason.', gift_add: 'Add gift',
  'err.BAD_PHONE': 'The phone number must have 10 digits and start with 0', 'err.MISSING_NAME': 'The customer name is missing', 'err.UNKNOWN_CUSTOMER': 'This customer is no longer in the catalog', 'err.UNKNOWN_CUSTOMER.hint': 'Remove the customer and choose again.',
  'err.DEBT_OFF': 'Selling on credit is off for this store', 'err.DEBT_OFF.hint': 'The customer must pay in full.', 'err.DEBT_NEED_CUSTOMER': 'Selling on credit needs the customer name and phone',
  'err.MANUAL_REASON_REQUIRED': 'A manual discount or gift line has no reason', 'err.MANUAL_DENIED': 'This account may not give gifts or discounts outside the promotions', 'err.MANUAL_DENIED.hint': 'Remove the manual discount or gift line and pay again, or ask someone who may.', 'err.LINE_AMOUNT_INVALID': '{line}: the discount is larger than the line',
  customer_orders_n: '{n} orders', customer_existed: 'Phone {phone} already belongs to {name} ({code}): using that customer.', c_find: 'Find customer', c_find_ph: 'Phone or name (accents optional)', c_loading: 'Loading customers…', c_failed: 'Could not load customers',
  c_name: 'Customer', c_tier: 'Tier', c_points: 'Points available', c_points_of: 'Points available ({tier} tier)', c_excel: 'Export Excel', c_excel_none: 'No customers to export.', c_last: 'Last purchase', c_email: 'Email', c_address: 'Address', c_cut: 'Only the first {n} customers are shown. Type a phone or name to narrow down.', c_history: 'Order history · {name}', c_history_failed: 'Could not load the order history',
  c_spent: 'Total spent', c_no_order: 'No orders yet.', c_newer: 'Newer orders', c_older: 'Older orders', c_page: 'Page {n}/{of}', 'err.PARTNER_UNUSABLE': 'This phone belongs to an archived customer or a supplier', 'err.PARTNER_UNUSABLE.hint': 'Ask a manager to reopen it in the catalog.',
};
