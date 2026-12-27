// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 01:59 PM Johnny Chu - Chu Hoàng Anh] L1-KM — promotion strings, English (same keys as promo-vi.ts).
import type { promoVi } from './promo-vi';

export const promoEn: Record<keyof typeof promoVi, string> = {
  promo: 'Promotions', promo_button: 'Promotions ({n})', promo_need_lines: 'Add an item first', promo_table: 'Choose gifts / prices', promo_none: 'No promotion applies to this cart yet.',
  promo_cheapest: 'Cheapest item free', promo_out: 'OUT OF STOCK', promo_discount: 'PROMO PRICE', promo_gift: 'GIFT {qty}', promo_block_out_of_stock: 'The gift is out of stock', promo_block_conflict: 'Overlaps with a promotion already chosen',
  coupon: 'Discount code', coupon_ph: 'Enter a discount code', coupon_add: 'Apply', coupon_drop: 'Remove code {code}', tag_promo: 'PROMO',
  promo_from_cart: 'taken from the items in the cart', promo_cut_stock: 'Only {qty}/{max} gifts in stock', promo_cut_pool: 'Shared gift pool has {qty}/{max} left', promo_lowered: 'Lowered to {qty}/{max}', promo_gift_qty: 'Gift quantity {name}',
  promo_title: 'Choose gifts / promotional prices', promo_extras: 'Discount code', promo_go: 'Go to payment (Enter)', promo_check: 'Check the promotions before payment', promo_sum: '{rows} promotion lines, {on} chosen', promo_filtered: 'showing {n} lines',
  promo_locked: 'This invoice is waiting for the server; promotions cannot be changed.', promo_cannot: 'This line cannot be chosen:', promo_removed: 'Promotion removed:', promo_applied: 'Promotion applied:', promo_again: 'Choose again',
  promo_filter: 'Filter promotions', promo_filter_ph: 'Filter by item code or name...', promo_pick: 'Pick', promo_pick_of: 'Choose {name}, {item}', promo_kind: 'Type', promo_qty: 'Gift qty', promo_one_of: 'pick one of the group',
  promo_nothing: 'No promotion to confirm.', promo_no_match: 'No line matches "{text}".', promo_pending: 'Choose every gift (one per "pick one" group) before payment.',
  'err.PROMO_CHANGED': 'The promotions have just changed', 'err.PROMO_CHANGED.hint': 'The order was not created. Everything was recalculated: check the promotions and the total, then pay again.',
};
