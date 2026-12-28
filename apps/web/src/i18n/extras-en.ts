// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 04:01 PM Johnny Chu - Chu Hoàng Anh] L1-BAN2 — order note, sale source and money summary strings, English (same keys as extras-vi.ts).
import type { extrasVi } from './extras-vi';

export const extrasEn: Record<keyof typeof extrasVi, string> = {
  source: 'Sale source',
  note_total: 'Order note',
  note_big: 'Order note (expanded)',
  note_ph: 'Note for this order…',
  note_expand: 'Expand',
  note_expand_title: 'Expand to write a longer note',
  note_desc: 'Printed on the receipt and saved with the order.',
  note_count: '{n}/{max} characters',
  note_done: 'Done',
  ship_pays: 'Shipping the customer pays', ship_hint: 'Collected for the carrier, outside the order total and the invoice. Leave empty when the shop pays.', ship_outside: 'Shipping collected (outside the total)',
  ship_no_qr: 'The customer pays shipping: take cash or use Several methods (a pending QR transfer cannot collect shipping).', ship_short: 'Shipping must be collected now in cash, by transfer or card: {amount} short',
  sum_goods: 'Goods',
  sum_discount: 'Discount',
  sum_tax: 'Tax included',
  sum_fold: 'Collapse',
  sum_unfold: 'Show all',
  sum_items: '{n} items',
  repriced: 'New prices applied to {n} item(s) in the cart: {skus}',
  send_unsure: 'No answer from the server yet. Press Send again: it is never recorded twice.', send_again: 'Send again',
  send_expired: 'The last attempt has no known result and is too old to send again. Check the list before recording a new one.',
  focus_on: 'Full view', focus_off: 'Exit full view', focus_hint: 'Full view: hide the top bar and keep the payment area',
  ot_vat: 'VAT invoice', ot_tech_fail: 'Order {no}: the invoice was not issued because of a technical error. Send it again from Tax invoices or Orders.', ot_send: 'E-invoice', ot_retry: 'Send invoice again', ot_cqt: 'Send to tax office again · {no}', ot_done: 'Reported · {no}', ot_pdf: 'Invoice PDF', ot_pdf_title: 'Invoice {no}',
  source_gone: 'Sale source "{name}" is no longer in use. The bill now uses "{to}", check the total.',
  line_no_price: '0 · no price', line_no_price_hint: 'This unit has no price yet and cannot be sold', line_no_tax: 'not set', line_no_tax_hint: 'This item has no tax rate in the catalog, so it cannot be sold', untaxed_n: '{n} items have no tax rate yet and cannot be sold.',
  blocked_min_total: 'The order total must be at least {min} VND.',
  not_for_sale: 'Not for sale', add_not_for_sale: '{name} is marked as not for sale; use a stock adjustment instead.', 'err.ITEM_NOT_FOR_SALE': '{line} is marked as not for sale', 'err.ITEM_NOT_FOR_SALE.hint': 'It can only leave stock through an adjustment. Remove this line and pay again.',
  lot_scan: '{name}: {lot}', lot_no: 'Lot {no}', lot_no_exp: 'no expiry date', lot_left: 'expires {date} ({n} days left)', lot_today: 'expires {date} (today)', lot_expired: 'expired {date} ({n} days ago)', lot_qty: 'lot stock {qty}', lot_none: 'this lot has no stock in this warehouse',
  // [2026-12-28 10:47 AM Johnny Chu - Chu Hoàng Anh] L2-HIEU-UNG
  fx_on: 'Effects: On', fx_off: 'Effects: Off', fx_off_hint: 'Turn off the moving effects. This device remembers the choice.', fx_on_hint: 'Turn on the moving effects of this theme (snow, turning drum…).',
};
