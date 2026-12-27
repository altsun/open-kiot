// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 08:13 PM Johnny Chu - Chu Hoàng Anh] L4-BCB-2 — VIEW bảng chung của các báo cáo: STT nối tiếp qua trang, ô lọc từng cột, chân bảng tổng cả khoảng, chuyển trang. ADAPT open-pos@104b3075:react/src/features/reports/ReportGrid.tsx.
import { Btn } from '@bizcity/web-shell/ui-kit';
import type { Got } from '../../model/report/api';
import { filterRows, footOf, isFiltering, show, type Col, type Words } from '../../model/report/grid';
import type { Filters } from '../../model/stock/rows';
import { Empty, opens } from '../stock/parts';

interface Props<R> { title: string; got: Got<R>; cols: readonly Col<R>[]; unit: string; filters: Filters; setFilters: (f: Filters) => void; keyOf: (r: R) => string; /** null = dòng không mở được đơn nào. */ open?: (r: R) => (() => void) | null; w: Words }
export function ReportGrid<R>({ title, got, cols, unit, filters, setFilters, keyOf, open, w }: Props<R>) {
  const { t, f } = w, rows = filterRows(got.items, cols, filters, w), filtering = isFiltering(filters), offset = got.size ? (got.page - 1) * got.size : 0;
  const n = (x: number) => show('qty', String(x), f);
  return (
    <div className="st-table"><table aria-label={title}>
      <thead>
        <tr><th className="ks-num">{t('st_no')}</th>{cols.map((c) => <th key={c.k} className={c.kind ? 'ks-num' : undefined}>{t(`bc_${c.k}`)}</th>)}</tr>
        <tr className="st-filter"><th />{cols.map((c) => <th key={c.k}><input type="search" autoComplete="off" aria-label={t('st_filter', { col: t(`bc_${c.k}`) })} placeholder={t('st_filter_ph')} value={filters[c.k] ?? ''} onChange={(e) => setFilters({ ...filters, [c.k]: e.target.value })} /></th>)}</tr>
      </thead>
      <tbody>
        {rows.length === 0 ? <Empty span={cols.length + 1}>{t(got.items.length ? 'bc_no_match' : 'bc_empty')}</Empty> : null}
        {rows.map((r, i) => {
          const go = open?.(r) ?? null;
          return <tr key={keyOf(r)} {...(go ? { ...opens(go), title: t('bc_open_order') } : {})}><td className="ks-num">{offset + i + 1}</td>{cols.map((c) => { const v = c.get(r, w); return <td key={c.k} className={c.kind ? 'ks-num' : undefined} data-neg={c.kind && v.startsWith('-') ? '' : undefined}>{show(c.kind, v, f)}</td>; })}</tr>;
        })}
      </tbody>
      <tfoot><tr><td />{cols.map((c, i) => { const v = footOf(c, rows, filtering ? null : got.sums, w); return <td key={c.k} className={c.kind ? 'ks-num' : undefined} data-sum={c.sum}>{v !== null ? show(c.kind, v, f) : i === 0 ? t(filtering ? 'bc_foot_filter' : 'bc_foot', { n: n(filtering ? rows.length : got.total), unit: t(unit) }) : ''}</td>; })}</tr></tfoot>
    </table></div>
  );
}
export function Pager({ got, busy, go, w: { t, f } }: { got: Got<unknown>; busy: boolean; go: (page: number) => void; w: Words }) {
  const pages = got.size ? Math.ceil(got.total / got.size) : 1, offset = (got.page - 1) * got.size, n = (x: number) => show('qty', String(x), f);
  if (pages < 2 && got.page === 1) return null;
  return (
    <nav className="st-pages" aria-label={t('bc_pages')}>
      <span>{t('bc_rows', { from: n(got.items.length ? offset + 1 : 0), to: n(got.items.length ? offset + got.items.length : 0), total: n(got.total) })}</span>
      <Btn size="sm" disabled={busy || got.page <= 1} onClick={() => go(got.page - 1)}>{t('bc_prev')}</Btn>
      <span>{t('bc_page', { page: n(got.page), pages: n(pages) })}</span>
      <Btn size="sm" disabled={busy || got.page >= pages} onClick={() => go(got.page + 1)}>{t('bc_next')}</Btn>
    </nav>
  );
}
