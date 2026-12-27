// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 06:03 PM Johnny Chu - Chu Hoàng Anh] L4-MAN-HAN — English strings (same keys as expiry-vi.ts).
import type { expiryVi } from './expiry-vi';

export const expiryEn: Record<keyof typeof expiryVi, string> = {
  st_tab_han: 'Expiring goods',
  hh_within: 'Expires within',
  hh_any: 'Any date',
  hh_within_n: '{n} days, including expired',
  hh_filter: 'Expiry date',
  hh_dated: 'Has expiry date',
  hh_all: 'All',
  hh_count: '{n} items · {qty} units',
  hh_clear: 'Clear column filters',
  hh_failed: 'Could not load goods by expiry date',
  hh_none: 'No goods in this range.',
  hh_open: 'See each lot',
  hh_lot: 'Lot',
  hh_exp: 'Expiry',
  hh_days: 'Remaining',
  hh_qty: 'Quantity',
  hh_no_date: 'No expiry date',
  hh_no_lot: '(no lot number)',
  hh_over: 'Expired {n} days ago',
  hh_today: 'Expires today',
  hh_left: '{n} days left',
  hh_lots: '{qty} {unit} in {n} lots / dates',
  hh_lots_of: 'Lots of {sku}',
  st_exp: 'Expiry',
  hh_groups: 'Strategic groups',
};
