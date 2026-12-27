// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 08:27 PM Johnny Chu - Chu Hoàng Anh] L1-TRA-CUU — chữ màn Tra cứu lịch sử toàn quốc, tiếng Anh.
import type { lookupVi } from './lookup-vi';
export const lookupEn: Record<keyof typeof lookupVi, string> = {
  tc_title: 'All-store history lookup', tc_note: 'Phone: the last few digits are enough. Name: accents are optional, at least 3 characters.',
  tc_label: 'Customer phone or name', tc_ph: 'Phone or customer name, e.g. 9255 · nguyen van thuy', tc_go: 'Look up', tc_going: 'Looking up…', tc_clear: 'Clear',
  tc_empty: 'Enter a phone number or customer name, then press Look up.', tc_short_phone: 'Enter at least 3 digits of the phone number.', tc_short_name: 'Enter at least 3 characters of the name.',
  tc_no_phone: 'No customer uses phone number {q}.', tc_no_part: 'No customer phone number contains {q}.', tc_no_name: 'No customer name matches "{q}".', tc_failed: 'Lookup failed. Try again later.',
  tc_matches: '{n} matching customers:', tc_match_group: 'Matching customers', tc_card: 'Customer {name}', tc_shops_n: 'Stores', tc_total: 'Total',
  tc_shops: 'Stores visited', tc_all: 'All stores', tc_shop_meta: '{n} orders · {total}', tc_orders: 'Customer orders', tc_orders_at: 'Customer orders at {shop}', tc_orders_failed: 'Could not load the customer orders',
  tc_click: 'Select a row to see the order', tc_shop: 'Store', tc_no: 'Receipt no.', tc_date: 'Date', tc_items: 'Items', tc_amount: 'Amount', tc_z: 'Has gifts on bill Z',
  cb_all: 'All-store history', cb_all_hint: 'Look up the customer purchase history across all stores, including this one', cb_globe: 'Look up all-store purchase history',
};
