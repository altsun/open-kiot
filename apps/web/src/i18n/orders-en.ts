// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-31 09:09 PM Johnny Chu - Chu Hoàng Anh] MM-5 — số trên phiếu khách cầm.
// [2026-12-27 11:55 AM Johnny Chu - Chu Hoàng Anh] L1-BILL — orders and bill strings, English (same keys as orders-vi.ts).
import type { ordersVi } from './orders-vi';

export const ordersEn: Record<keyof typeof ordersVi, string> = {
  screens: 'Screens', print: 'Print bill (P)', reprint: 'Reprint bill', print_failed: 'The bill of order {no} was not printed.', print_drop: 'Dismiss', bill_wait: 'Preparing the bill…',
  o_loading: 'Loading orders…', o_none: 'No orders in this period.', o_failed: 'Could not load the orders',
  o_cut: 'This period has {total} orders; only the latest {n} are loaded. Narrow the dates to filter them all.', o_refresh: 'Refresh', o_sell_new: 'New sale', o_refreshing: 'Loading…',
  o_code: 'Order no.', o_customer: 'Customer', o_total: 'Total', o_status: 'Payment', o_date: 'Sale date', o_count: '{n} orders',
  o_detail: 'Order {no}', o_detail_loading: 'Order', o_created: 'Created', o_phone: 'Phone', o_seller: 'Cashier', o_gift: 'Gift', o_paid: 'Collected', o_debt: 'On credit', o_offset: 'Returned goods credit', o_close: 'Close',
  o_printed_no: '(printed as {no})',
  o_not_found: 'This order was not found',
  'pay.paid': 'Paid', 'pay.partially_paid': 'Partly on credit', 'pay.unpaid': 'Unpaid',
};
