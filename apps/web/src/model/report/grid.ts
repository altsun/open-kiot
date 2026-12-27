// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 08:13 PM Johnny Chu - Chu Hoàng Anh] L4-BCB-2 — MODEL thuần của bảng báo cáo: chữ của ô, lọc cột trên trang, dòng tổng, bảng Excel, tải đủ mọi trang để xuất. PORT open-pos@104b3075:react/src/features/reports/grid.ts, shared/table/columnFilter.ts.
import type { ShellT } from '@bizcity/web-shell/i18n-core';
import { showMoney, showQty, sumQty, type Fmt } from '../sale/money';
import { matches, type Filters } from '../stock/rows';
import { num, type Cell } from '../stock/sheet';
import type { Got } from './api';

export interface Words { t: ShellT; f: Fmt }
export interface Col<R> { /** Khoá chữ tiêu đề: bc_<k>. */ k: string; get: (r: R, w: Words) => string; kind?: 'money' | 'qty' | 'percent'; /** Tên tổng máy chủ trả; có thì cột được cộng. */ sum?: string }

/** Xuất Excel tối đa từng này dòng; nhiều hơn thì báo thu hẹp khoảng ngày, không xuất thiếu. */
export const EXPORT_MAX = 20_000;
export const percent = (v: string, f: Fmt): string => `${Number(v).toLocaleString(f.locale ?? 'vi-VN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`;
export const show = (kind: Col<never>['kind'], v: string, f: Fmt): string => (kind === 'money' ? showMoney(v, f) : kind === 'qty' ? showQty(v, f) : kind === 'percent' ? percent(v, f) : v);
const digits = (s: string) => s.replace(/\D+/g, '');
/** Cột chữ: chứa là khớp, bỏ dấu. Cột số: chỉ so chữ số, nên "150.000" khớp 150000. */
export function filterRows<R>(rows: readonly R[], cols: readonly Col<R>[], filters: Filters, w: Words): R[] {
  const on = cols.filter((c) => (filters[c.k] ?? '').trim() !== '');
  return rows.filter((r) => on.every((c) => { const v = c.get(r, w), q = filters[c.k]!; return c.kind ? digits(q) !== '' && digits(v).includes(digits(q)) : matches(v, q); }));
}
export const isFiltering = (filters: Filters): boolean => Object.values(filters).some((v) => v.trim() !== '');

/** Ô chân bảng: tổng cả khoảng của máy chủ; đang lọc cột thì cộng các dòng đang hiện. Tỉ trọng luôn là 100% khi có doanh thu. */
export function footOf<R>(c: Col<R>, rows: readonly R[], sums: Got<R>['sums'] | null, w: Words): string | null {
  if (c.kind === 'percent') return rows.some((r) => /[1-9]/.test(c.get(r, w))) ? '100' : '0';
  return c.sum ? (sums ? (sums[c.sum] ?? null) : sumQty(rows.map((r) => c.get(r, w)))) : null;
}
export function gridSheet<R>(cols: readonly Col<R>[], rows: readonly R[], unit: string, w: Words): Cell[][] {
  const cell = (c: Col<R>, v: string): Cell => (c.kind === 'percent' ? percent(v, w.f) : c.kind ? num(v) : v);
  return [
    [w.t('st_no'), ...cols.map((c) => w.t(`bc_${c.k}`))],
    ...rows.map((r, i) => [num(String(i + 1)), ...cols.map((c) => cell(c, c.get(r, w)))]),
    ['', ...cols.map((c, i): Cell => { const v = footOf(c, rows, null, w); return v !== null ? cell(c, v) : i === 0 ? w.t('bc_total_rows', { n: rows.length, unit: w.t(unit) }) : ''; })],
  ];
}

export type All<R> = { rows: R[] } | { tooMany: number };
/** Tải lại mọi trang của khoảng lọc, lần lượt từ trang 1. */
export async function loadAll<R>(load: (page: number) => Promise<Got<R>>): Promise<All<R>> {
  const rows: R[] = [];
  for (let page = 1; ; page++) {
    const g = await load(page);
    if (g.total > EXPORT_MAX) return { tooMany: g.total };
    rows.push(...g.items);
    if (g.size === 0 || g.items.length < g.size || rows.length >= g.total) return { rows };
  }
}
