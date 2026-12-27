// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 04:44 PM Johnny Chu - Chu Hoàng Anh] L1-KIEM-GIO — chữ hộp kiểm giỏ, tiếng Anh.
import type { verifyVi } from './verify-vi';

export const verifyEn: Record<keyof typeof verifyVi, string> = {
  kt_stop: 'Some items cannot be sold', kt_changed: 'The cart was updated to the latest stock and prices',
  kt_stop_hint: 'Remove the lines below, then take payment again.', kt_changed_hint: 'Check the cart, then press pay (F7 / F8 / F9) again.',
  kt_drop: 'Remove lines that cannot be sold', kt_ok: 'Got it',
  blocked_verifying: 'Checking stock and prices…', kt_unchecked: 'Could not check the latest stock and prices (offline). You can still take payment; the server checks again.',
  kt_unit_gone: 'Unit "{from}" is no longer in the price list → changed to {qty} "{to}"',
  kt_unit_down: '{stock} left → not enough for 1 "{from}", changed to "{to}"',
  kt_whole: 'Quantity {from} → {to} {unit} (this unit is sold in whole numbers only)',
  kt_qty_down: 'Quantity {from} → {to} {unit} (only {stock} left)',
  kt_price: 'Price {from} → {to} / {unit}', kt_tax: 'Tax {from} → {to}',
  kt_gone: 'This item is no longer sold', kt_no_tax: 'This item has NO tax rate, it cannot be sold', kt_no_price: 'Unit "{unit}" has no price in this shop, ask accounting to set it',
  kt_out: 'Out of stock', kt_held_tabs: '{stock} left, other invoices hold all {held}',
  kt_held_same: '{stock} left, but this invoice already takes {need}: remove the duplicate lines', kt_short: '{stock} left, not enough for 1 "{unit}"',
};
