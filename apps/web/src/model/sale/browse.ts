// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 05:55 PM Johnny Chu - Chu Hoàng Anh] L1-DUYET-NHOM — MODEL duyệt hàng theo nhóm ở màn bán: hỏi máy chủ, câu ghi chú của từng dòng. PORT open-pos@104b3075:assets/js/pos-category.js (nhóm, bộ lọc) và pos-mobile-flow.js:505 (mốc Bán chạy, Tồn lâu).
import type { ShellT } from '@bizcity/web-shell/i18n-core';
import type { KeyedCall } from '../http';
import type { FoundItem } from './cart';
import { showQty, type Fmt } from './money';

export const FILTERS = ['strategic', 'under_24m', 'all', 'best_selling', 'idle_stock'] as const;
export type BrowseFilter = (typeof FILTERS)[number];
/** Mốc của từng bộ lọc; dòng đầu là mốc mở sẵn. */
export const PERIODS: Partial<Record<BrowseFilter, readonly string[]>> = { best_selling: ['today', '3days', '7days', '30days'], idle_stock: ['idle3', 'idle7'] };
export interface GroupNode { code: string; name: string; parent: string | null; depth: number; count: number; total: number }
export interface BrowseItem extends FoundItem { qty_sold?: string; revenue?: string; /** null = không bán lần nào trong khoảng máy chủ tra ngược. */ idle_days?: number | null; stock_value?: string }
export interface BrowseAsk { group: string; filter: BrowseFilter; period: string; page: number }
export interface BrowsePage { total: number; page: number; per_page: number; items: BrowseItem[] }
export const FIRST: BrowseAsk = { group: '', filter: 'strategic', period: '', page: 1 };
/** Đổi nhóm hay bộ lọc thì về trang 1; bộ lọc không có mốc thì bỏ mốc, có mốc thì lấy mốc đầu. */
export function turn(a: BrowseAsk, to: Partial<BrowseAsk>): BrowseAsk {
  const next = { ...a, page: 1, ...to };
  return to.filter && to.filter !== a.filter ? { ...next, period: PERIODS[to.filter]?.[0] ?? '' } : next;
}
export const lastPage = (p: BrowsePage): number => Math.max(1, Math.ceil(p.total / p.per_page));

const READ = { timeoutMs: 10_000 };
export const browseApi = (call: KeyedCall) => ({
  groups: async (quay: string): Promise<GroupNode[]> => ((await call('kiot.sale.groups', { quay }, READ)) as { groups: GroupNode[] }).groups,
  list: (quay: string, a: BrowseAsk): Promise<BrowsePage> => call('kiot.sale.browse', { quay, ...a }, READ) as Promise<BrowsePage>,
});

export function browseNote(it: BrowseItem, t: ShellT, f: Fmt): string {
  if (it.qty_sold !== undefined) return t('bw_sold', { qty: showQty(it.qty_sold, f) });
  if (it.idle_days !== undefined) return it.idle_days === null ? t('bw_never') : t('bw_idle', { n: it.idle_days });
  return '';
}
