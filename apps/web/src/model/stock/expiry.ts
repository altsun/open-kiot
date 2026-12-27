// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 06:03 PM Johnny Chu - Chu Hoàng Anh] L4-MAN-HAN — MODEL thuần của màn Hàng sắp hết hạn: hợp đồng kiot.expiring-goods.list, mức gấp, gộp theo hạn, lọc cột, dòng Excel. ADAPT open-pos@104b3075:templates/front/pos-expiring.php (getDaysMeta, buildDetailRows, getFilteredProducts).
import type { ShellT } from '@bizcity/web-shell/i18n-core';
import type { KeyedCall } from '../http';
import { showMoney, showQty, sumQty, type Fmt } from '../sale/money';
import { at } from './api';
import { byColumns, type Filters } from './rows';
import { num, type Cell } from './sheet';

export interface Entry { lot_no: string; exp_date: string | null; quantity: string; days_remaining: number | null }
export interface Expiring { item_id: string; sku: string; name: string; unit: string; sale_price: string; total_qty: string; actual_stock: string; max_qty: string | null; earliest_exp_date: string | null; min_days_remaining: number | null; strategic_group: { code: string; label: string } | null; entries: Entry[] }
export interface ExpiryList { khos: string[]; summary: { total_products: number; total_entries: number; total_qty: string }; products: Expiring[] }
/** 0 = không giới hạn. */
export const DAYS = [0, 7, 15, 30, 60, 90, 180] as const;
export const expiryList = (call: KeyedCall, b: string | null, days: number, dated: boolean): Promise<ExpiryList> => call('kiot.expiring-goods.list', { ...at(b), days, hsd_filter: dated ? 'has_hsd' : 'all' }, { timeoutMs: 20_000 });

/** Quá hạn hoặc còn tới 7 ngày: đỏ; tới 15 ngày: vàng. */
export const urgency = (days: number | null): 'hot' | 'warm' | undefined => (days === null || days > 15 ? undefined : days <= 7 ? 'hot' : 'warm');
export const daysText = (days: number | null, t: ShellT): string => (days === null ? t('hh_no_date') : days < 0 ? t('hh_over', { n: -days }) : days === 0 ? t('hh_today') : t('hh_left', { n: days }));
export const vnDay = (d: string | null): string => (d ? d.split('-').reverse().join('/') : '');
export const EXPIRY_COLS = ['sku', 'name', 'price', 'qty', 'max', 'exp'] as const;
/** Lọc theo đúng chữ hiện trên màn. */
export function viewExpiry(rows: readonly Expiring[], filters: Filters, t: ShellT, f: Fmt): Expiring[] {
  const seen = rows.map((r) => ({ r, sku: r.sku, name: r.name, price: showMoney(r.sale_price, f), qty: showQty(r.total_qty, f), max: r.max_qty === null ? '' : showQty(r.max_qty, f), exp: `${vnDay(r.earliest_exp_date)} ${daysText(r.min_days_remaining, t)}` }));
  return byColumns(seen, filters).map((x) => x.r);
}
/** Các nhóm chiến lược có trong danh sách, giữ thứ tự máy chủ đã xếp, kèm số mặt hàng. */
export function strategicGroups(rows: readonly Expiring[]): { code: string; label: string; n: number }[] {
  const m = new Map<string, { code: string; label: string; n: number }>();
  for (const { strategic_group: g } of rows) if (g) m.set(g.code, { ...g, n: (m.get(g.code)?.n ?? 0) + 1 });
  return [...m.values()];
}
/** Chọn nhiều nhóm là lấy hàng của một trong các nhóm đó; không chọn, hoặc nhóm đã chọn không còn trong danh sách, thì lấy hết. */
export function inGroups(rows: readonly Expiring[], picked: readonly string[]): readonly Expiring[] {
  const on = strategicGroups(rows).filter((g) => picked.includes(g.code)).map((g) => g.code);
  return on.length ? rows.filter((r) => r.strategic_group && on.includes(r.strategic_group.code)) : rows;
}
/** Các lô cùng số, cùng hạn gộp lại; hạn gần trước, không hạn cuối. */
export function byDate(entries: readonly Entry[]): Entry[] {
  const m = new Map<string, Entry>();
  for (const e of entries) { const k = JSON.stringify([e.exp_date, e.lot_no]), had = m.get(k); m.set(k, had ? { ...had, quantity: sumQty([had.quantity, e.quantity]) } : e); }
  return [...m.values()].sort((a, b) => (a.days_remaining ?? Infinity) === (b.days_remaining ?? Infinity) ? (a.lot_no < b.lot_no ? -1 : 1) : (a.days_remaining ?? Infinity) - (b.days_remaining ?? Infinity));
}
/** Mỗi hạn một dòng: người đi kiểm cần thấy từng lô. */
export const expirySheet = (rows: readonly Expiring[], t: ShellT): Cell[][] => [
  ['st_no', 'st_sku', 'st_name', 'st_unit', 'st_price', 'hh_lot', 'hh_exp', 'hh_days', 'hh_qty', 'st_max'].map((k) => t(k)),
  ...rows.flatMap((r) => byDate(r.entries).map((e) => [r.sku, r.name, r.unit, num(r.sale_price), e.lot_no, vnDay(e.exp_date), e.days_remaining === null ? '' : num(String(e.days_remaining)), num(e.quantity), num(r.max_qty)] as Cell[])).map((r, i) => [num(String(i + 1)), ...r]),
];
