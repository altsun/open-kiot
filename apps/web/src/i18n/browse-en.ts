// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 05:55 PM Johnny Chu - Chu Hoàng Anh] L1-DUYET-NHOM — English strings (same keys as browse-vi.ts).
import type { browseVi } from './browse-vi';

export const browseEn: Record<keyof typeof browseVi, string> = {
  bw_open: 'Browse',
  bw_title: 'Browse items by group',
  bw_groups: 'Item groups',
  bw_all_groups: 'All groups',
  bw_filter: 'Filter',
  bw_period: 'Period',
  bw_items: 'Items in this group',
  bw_f_strategic: 'Strategic',
  bw_f_under_24m: 'Under 24 months',
  bw_f_all: 'All',
  bw_f_best_selling: 'Best selling',
  bw_f_idle_stock: 'Slow stock',
  bw_p_today: 'Today',
  bw_p_3days: '3 days',
  bw_p_7days: '7 days',
  bw_p_30days: '30 days',
  bw_p_idle3: '3 days',
  bw_p_idle7: '1 week',
  bw_none: 'No items',
  bw_none_strategic: 'No strategic items in this group. Choose "All" to see every item.',
  bw_stock: 'Stock {qty}',
  bw_sold: '{qty} sold',
  bw_idle: 'not sold for {n} days',
  bw_never: 'not sold for a long time',
  bw_prev: 'Previous',
  bw_next: 'Next',
  bw_page: 'Page {n}/{of} · {total} items',
  bw_done: 'Done',
  bw_retry: 'Try again',
};
