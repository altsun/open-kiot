// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 07:13 PM Johnny Chu - Chu Hoàng Anh] L1-VOUCHER — customer voucher wording, English.
import type { voucherVi } from './voucher-vi';
export const voucherEn: Record<keyof typeof voucherVi, string> = {
  vc_title: 'Customer vouchers', vc_code: 'Voucher code', vc_code_ph: 'Enter a voucher code', vc_use: 'Use', vc_use_of: 'Use voucher {code}', vc_remove: 'Remove', vc_drop: 'Remove voucher {code}',
  vc_full: 'Up to {n} codes per order.', vc_shop: 'store', vc_brand: 'brand', vc_until: 'valid to {date}', vc_percent: '{n}% off', vc_percent_max: '{n}% off, up to {max}đ',
  vc_line_shop: 'Voucher {code} ({name}): −{amount}', vc_line_brand: 'Voucher {code} ({name}) — brand pays {amount}', vc_customer_pays: 'Customer pays',
  vc_paid: 'Voucher {code} ({name})', vc_next: 'Voucher for next purchase {name}',
  'err.VOUCHER_NEED_CUSTOMER.hint': 'Choose the customer first.', 'err.VOUCHER_NOT_OWNER.hint': 'Choose the customer the voucher was issued to.', 'err.VOUCHER_NO_ROOM.hint': 'Remove a voucher.',
  pv_sheets: '× {n}', pv_times: '{name} × {n}', pv_one: 'At least one {d}đ voucher is needed', pv_multiple: 'Must be a multiple of {d}đ — nearest: {near}đ',
  'err.VOUCHER_TYPE_UNKNOWN.hint': 'The order was not created. Reopen the payment box to see the voucher types the shop accepts.',
  'err.VOUCHER.hint': 'The order was not created. Remove that voucher from the order and pay again.',
};
