// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 04:22 PM Johnny Chu - Chu Hoàng Anh] L4-MAN-TON — VIEW cột nhóm hàng và bảng của Báo cáo tồn kho.
import { useState } from 'react';
import type { ShellT } from '@bizcity/web-shell/i18n-core';
import { Btn } from '@bizcity/web-shell/ui-kit';
import { showMoney, showQty } from '../../model/sale/money';
import type { SaleQtyParts, StockRow } from '../../model/stock/api';
import { matches, reportTotals, rowKey, type Filters, type Group } from '../../model/stock/rows';
import { StockElsewhere } from './StockElsewhere';
import { Empty, FilterRow, hintOf, Qty } from './parts';
import type { TabProps } from './StockPage';

export function Groups({ all, picked, onChange, t }: { all: readonly Group[]; picked: readonly string[]; onChange: (g: readonly string[]) => void; t: ShellT }) {
  const [q, setQ] = useState('');
  const seen = all.filter((g) => matches(g.name, q)), names = seen.map((g) => g.name), full = names.length > 0 && names.every((n) => picked.includes(n));
  return (
    <aside className="ks-card" aria-label={t('st_groups')}>
      <h2>{t('st_groups')}</h2><small>{picked.length ? t('st_groups_n', { n: picked.length }) : t('st_groups_all')}</small>
      {all.length === 0 ? <p className="ks-none">{t('st_groups_none')}</p> : (
        <>
          <input type="search" autoComplete="off" aria-label={t('st_groups_find')} placeholder={t('st_groups_find')} value={q} onChange={(e) => setQ(e.target.value)} />
          <Btn size="sm" disabled={names.length === 0} onClick={() => onChange(full ? picked.filter((p) => !names.includes(p)) : [...new Set([...picked, ...names])])}>{t(full ? 'st_groups_clear' : 'st_groups_pick')}</Btn>
          <ul>{seen.map((g) => <li key={g.name}><label><input type="checkbox" checked={picked.includes(g.name)} onChange={(e) => onChange(e.target.checked ? [...picked, g.name] : picked.filter((p) => p !== g.name))} /><span>{g.name}</span><small>{g.count}</small></label></li>)}</ul>
        </>
      )}
    </aside>
  );
}

const COLS: readonly [string, boolean][] = [['no', true], ['sku', false], ['name', false], ['kho', false], ['alias', false], ['qty', true], ['sale_qty', false], ['price', true], ['transit', true], ['max', true], ['need', true], ['unit', false]];
export function ReportTable({ v, rows, kho, filters, setFilters, t, f }: { rows: readonly StockRow[]; kho: string; filters: Filters; setFilters: (x: Filters) => void } & TabProps) {
  const sum = reportTotals(rows);
  return (
    <div className="st-table"><table aria-label={t('st_tab_ton')}>
      <thead>
        <tr>{COLS.map(([k, right]) => <th key={k} className={right ? 'ks-num' : undefined} title={hintOf(k, t)}>{t(`st_${k}`)}</th>)}</tr>
        <FilterRow cols={COLS.map(([k]) => (['sku', 'name', 'kho', 'alias', 'unit'].includes(k) ? k : null))} value={filters} onChange={setFilters} t={t} />
      </thead>
      <tbody>
        {rows.length === 0 ? <Empty span={12}>{t('st_none')}</Empty> : null}
        {rows.map((r, i) => (
          <tr key={rowKey(r)}>
            <td className="ks-num">{i + 1}</td><td><b>{r.sku}</b></td><td>{r.name}</td><td>{r.kho}</td><td>{r.alias}</td><td className="ks-num" data-neg={r.qty.startsWith('-') ? '' : undefined}>{v.quay ? <StockElsewhere call={v.call} quay={v.quay} item={r}><b>{showQty(r.qty, f)}</b></StockElsewhere> : <b>{showQty(r.qty, f)}</b>}</td><td title={r.sale_qty.text}><SaleQty p={r.sale_qty} t={t} /></td>
            <td className="ks-num">{showMoney(r.price, f)}đ</td><Qty v={r.in_transit} f={f} /><Qty v={r.max} f={f} /><Qty v={r.need} f={f} /><td>{r.unit}</td>
          </tr>
        ))}
      </tbody>
      {rows.length === 0 ? null : <tfoot><tr><td colSpan={5}>{t(kho ? 'st_total_kho' : 'st_total')}</td><td className="ks-num">{showQty(sum.qty, f)}</td><td colSpan={2} /><td className="ks-num">{showQty(sum.in_transit, f)}</td><td className="ks-num">{showQty(sum.max, f)}</td><td className="ks-num">{showQty(sum.need, f)}</td><td /></tr></tfoot>}
    </table></div>
  );
}
/** Tách số / đơn vị / phần lẻ để người đi kiểm không đọc nhầm. */
const SaleQty = ({ p, t }: { p: SaleQtyParts; t: ShellT }) => <span className="st-sale" data-neg={p.neg ? '' : undefined}><b>{p.n}</b> <em>{p.u}</em>{p.r ? <small> {t('st_loose', { n: p.r, unit: p.ru })}</small> : null}</span>;
