// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 04:22 PM Johnny Chu - Chu Hoàng Anh] L4-MAN-TON — MODEL thuần của màn Tồn kho: lọc cột không dấu, nhóm hàng, kiểm đặc biệt, dòng tổng, dòng Excel. Theo open-pos@104b3075:react/src/features/khoTonXuat/khoRows.ts và shared/table/columnFilter.ts.
import type { ShellT } from '@bizcity/web-shell/i18n-core';
import { sumQty } from '../sale/money';
import type { Card, LedgerKey, LedgerRow, Moved, StockRow } from './api';
import { num, type Cell } from './sheet';

export const fold = (s: string): string => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[đĐ]/g, 'd').toLowerCase();
export const matches = (text: string, needle: string): boolean => fold(text).includes(fold(needle.trim()));

/** Dấu của số lượng kho (tới 4 số lẻ). `sign` của màn bán đọc theo tiền, 2 số lẻ, nên gặp 0.125 là ném lỗi. */
export const signQty = (v: string): -1 | 0 | 1 => (!/[1-9]/.test(v) ? 0 : v.startsWith('-') ? -1 : 1);

export type Filters = Readonly<Record<string, string>>;
/** Mỗi ô lọc một cột; cột trống không lọc; các cột phải khớp cùng lúc. */
export function byColumns<T extends object>(rows: readonly T[], filters: Filters): T[] {
  const on = Object.entries(filters).filter(([, v]) => v.trim() !== '');
  return rows.filter((r) => on.every(([k, v]) => matches(String((r as Record<string, unknown>)[k] ?? ''), v)));
}

export interface Group { name: string; count: number }
/** Nhóm hàng có trong báo cáo; đếm MÃ, không đếm dòng (một mã nằm ở nhiều kho). */
export function groupsOf(rows: readonly StockRow[]): Group[] {
  const m = new Map<string, Set<string>>();
  for (const r of rows) if (r.group) m.set(r.group, (m.get(r.group) ?? new Set()).add(r.item_id));
  return [...m].map(([name, ids]) => ({ name, count: ids.size })).sort((a, b) => a.name.localeCompare(b.name, 'vi'));
}

/** Kiểm đặc biệt: câu "phát sinh gì" theo kho và mặt hàng. */
export interface Special { from: string; to: string; items: ReadonlyMap<string, string> }
export const rowKey = (r: { kho: string; item_id: string }): string => `${r.kho}|${r.item_id}`;
export const specialOf = (m: Moved): Special => ({ from: m.from, to: m.to, items: new Map(m.items.map((x) => [rowKey(x), x.summary])) });

export interface ReportView { kho: string; groups: readonly string[]; special: Special | null; filters: Filters }
export function viewReport(rows: readonly StockRow[], v: ReportView): StockRow[] {
  return byColumns(rows.filter((r) => (!v.kho || r.kho === v.kho) && (v.groups.length === 0 || v.groups.includes(r.group)) && (!v.special || v.special.items.has(rowKey(r)))), v.filters);
}
export const skuCount = (rows: readonly { item_id: string }[]): number => new Set(rows.map((r) => r.item_id)).size;
export const reportTotals = (rows: readonly StockRow[]) => ({
  qty: sumQty(rows.map((r) => r.qty)), in_transit: sumQty(rows.map((r) => r.in_transit)), max: sumQty(rows.map((r) => r.max ?? '0')), need: sumQty(rows.map((r) => r.need ?? '0')),
});

export const LEDGER_KEYS: readonly LedgerKey[] = ['ton_dau', 'nhap', 'nhap_lai', 'nhap_nb', 'xuat_nb', 'xuat_ban', 'xuat_tra', 'xuat_dc', 'dc_signed', 'khac', 'ton_cuoi'];
export const viewLedger = (rows: readonly LedgerRow[], kho: string, filters: Filters): LedgerRow[] => byColumns(rows.filter((r) => !kho || r.kho === kho), filters);
export const ledgerTotals = (rows: readonly LedgerRow[]) => Object.fromEntries(LEDGER_KEYS.map((k) => [k, sumQty(rows.map((r) => r[k]))])) as Record<LedgerKey, string>;

const vn = (d: string) => d.split('-').reverse().join('/');
export const rangeText = (from: string, to: string, t: ShellT): string => (from === to ? t('st_on', { day: vn(from) }) : t('st_between', { from: vn(from), to: vn(to) }));
const plain = (d: string) => d.replaceAll('-', '');
export const specialName = (s: Special): string => `kiem-dac-biet-${plain(s.from)}${s.to === s.from ? '' : `-${plain(s.to)}`}`;

export const reportSheet = (rows: readonly StockRow[], t: ShellT): Cell[][] => [
  ['st_no', 'st_sku', 'st_name', 'st_kho', 'st_alias', 'st_qty', 'st_sale_qty', 'st_price', 'st_transit', 'st_max', 'st_need', 'st_unit'].map((k) => t(k)),
  ...rows.map((r, i) => [num(String(i + 1)), r.sku, r.name, r.kho, r.alias, num(r.qty), r.sale_qty.text, num(r.price), num(r.in_transit), num(r.max), num(r.need), r.unit]),
];
/** Danh sách đi kiểm: cột cuối để trống ghi số đếm được. */
export const specialSheet = (rows: readonly StockRow[], s: Special, t: ShellT): Cell[][] => [
  [t('st_special_title', { range: rangeText(s.from, s.to, t) })],
  ['st_no', 'st_sku', 'st_name', 'st_kho', 'st_qty', 'st_sale_qty', 'st_moved', 'st_counted'].map((k) => t(k)),
  ...rows.map((r, i) => [num(String(i + 1)), r.sku, r.name, r.kho, num(r.qty), r.sale_qty.text, s.items.get(rowKey(r)) ?? '', '']),
];
export const ledgerSheet = (rows: readonly LedgerRow[], t: ShellT): Cell[][] => [
  [...['st_no', 'st_sku', 'st_name', 'st_kho'].map((k) => t(k)), ...LEDGER_KEYS.map((k) => t(`st_${k}`)), t('st_unit')],
  ...rows.map((r, i) => [num(String(i + 1)), r.sku, r.name, r.kho, ...LEDGER_KEYS.map((k) => num(r[k])), r.unit]),
];
const some = (q: string): Cell => (signQty(q) !== 0 ? num(q) : '');
export const cardSheet = (c: Card, when: (iso: string) => string, t: ShellT): Cell[][] => [
  ['st_no', 'st_when', 'st_kho', 'st_doc', 'st_desc', 'st_in', 'st_out', 'st_running'].map((k) => t(k)),
  ['', '', '', '', t('st_opening'), '', '', num(c.ton_dau)],
  ...c.rows.map((r, i) => [num(String(i + 1)), when(r.ngay), r.kho, r.phieu, r.dien_giai, some(r.nhap), some(r.xuat), num(r.ton_luy_ke)]),
];
