// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 07:13 PM Johnny Chu - Chu Hoàng Anh] L4-MAN-DM — VIEW hai bảng soạn: hàng có sẵn (max hiện tại, gợi ý, bán mỗi ngày, max đề nghị, cảnh báo; 100 dòng một trang) và hàng mới. ADAPT open-pos@104b3075:react/src/features/thietLap/MaxRequestScreen.tsx (ExistingEditor, NewEditor).
import { useState } from 'react';
import { Btn } from '@bizcity/web-shell/ui-kit';
import { showQty, type Fmt } from '../../model/sale/money';
import { hintOf, newErrors, sends, type HaveRow, type NewRow } from '../../model/stock/max';
import type { ShellT } from '@bizcity/web-shell/i18n-core';
import { Empty } from './parts';

type P<R> = { rows: readonly R[]; onChange: (go: (rows: R[]) => R[]) => void; t: ShellT; f: Fmt };
const PAGE = 100;
const put = <R extends { key: string }>(key: string, p: Partial<R>) => (rows: R[]) => rows.map((r) => (r.key === key ? { ...r, ...p } : r));
const Drop = ({ label, go }: { label: string; go: () => void }) => <button type="button" className="ks-x" aria-label={label} title={label} onClick={go}>×</button>;
export const Warn = ({ r, t, f }: { r: Pick<HaveRow, 'text' | 'current'>; t: ShellT; f: Fmt }) => { const h = hintOf(r, f); return <td data-hint={sends(h) ? 'send' : h.key === 'mx_h_bad' ? 'bad' : undefined}>{t(h.key, { from: h.from && showQty(h.from, f), to: h.to && showQty(h.to, f) })}</td>; };
const n = (v: string | null, f: Fmt) => (v === null ? '-' : showQty(v, f));

export function HaveRows({ rows, onChange, t, f }: P<HaveRow>) {
  const [at, setAt] = useState(1), pages = Math.max(1, Math.ceil(rows.length / PAGE)), page = Math.min(at, pages);
  return (
    <>
      <div className="st-table"><table aria-label={t('mx_doc_lines')}>
        <thead><tr><th>{t('st_sku')}</th><th>{t('st_name')}</th><th className="ks-num">{t('mx_now')}</th><th className="ks-num">{t('mx_suggest')}</th><th className="ks-num">{t('mx_avg')}</th><th>{t('mx_want')}</th><th>{t('mx_line_note')}</th><th>{t('mx_warn')}</th><th /></tr></thead>
        <tbody>
          {rows.length === 0 ? <Empty span={9}>{t('mx_start_have')}</Empty> : null}
          {rows.slice((page - 1) * PAGE, page * PAGE).map((r) => (
            <tr key={r.key}>
              <td><b>{r.sku}</b></td><td>{r.name}</td><td className="ks-num">{n(r.current, f)}</td><td className="ks-num">{n(r.suggested, f)}</td><td className="ks-num">{r.avg && /[1-9]/.test(r.avg) ? `${showQty(r.avg, f)}${r.days ? ` ${t('mx_days', { n: r.days })}` : ''}` : '-'}</td>
              <td><input className="ks-num st-sl" inputMode="decimal" autoComplete="off" placeholder={r.suggested && /[1-9]/.test(r.suggested) ? showQty(r.suggested, f) : 'Max'} aria-label={t('mx_want_of', { sku: r.sku })} value={r.text} onChange={(e) => onChange(put<HaveRow>(r.key, { text: e.target.value }))} /></td>
              <td><input autoComplete="off" maxLength={300} aria-label={t('mx_note_line', { sku: r.sku })} value={r.note} onChange={(e) => onChange(put<HaveRow>(r.key, { note: e.target.value }))} /></td>
              <Warn r={r} t={t} f={f} /><td><Drop label={t('mx_drop_of', { sku: r.sku })} go={() => onChange((x) => x.filter((y) => y.key !== r.key))} /></td>
            </tr>
          ))}
        </tbody>
      </table></div>
      {pages < 2 ? null : <nav className="st-pages" aria-label={t('st_paging')}><span>{t('mx_page', { page, pages })}</span><Btn size="sm" disabled={page <= 1} onClick={() => setAt(page - 1)}>{t('st_prev')}</Btn><Btn size="sm" disabled={page >= pages} onClick={() => setAt(page + 1)}>{t('st_next')}</Btn></nav>}
    </>
  );
}

const FIELDS = [['name', 'st_name', 300], ['ncc', 'mx_ncc', 64], ['unit', 'st_unit_short', 32], ['pack', 'mx_pack', 20], ['text', 'mx_max_shop', 20], ['note', 'st_note', 300]] as const;
export function NewRows({ rows, onChange, t, f }: P<NewRow>) {
  return (
    <div className="st-table"><table aria-label={t('mx_doc_lines')}>
      <thead><tr><th>#</th>{FIELDS.map(([k, label]) => <th key={k}>{t(label)}{k === 'name' || k === 'text' ? ' *' : ''}</th>)}<th>{t('dn_i_check')}</th><th /></tr></thead>
      <tbody>
        {rows.length === 0 ? <Empty span={9}>{t('mx_start_new')}</Empty> : null}
        {rows.map((r, i) => {
          const e = newErrors(r, f);
          return (
            <tr key={r.key}>
              <td>{i + 1}</td>
              {FIELDS.map(([k, label, max]) => <td key={k}><input className={k === 'pack' || k === 'text' ? 'ks-num st-sl' : undefined} inputMode={k === 'pack' || k === 'text' ? 'decimal' : undefined} autoComplete="off" maxLength={max} aria-label={t('mx_cell_of', { col: t(label), n: i + 1 })} value={r[k]} onChange={(ev) => onChange(put<NewRow>(r.key, { [k]: ev.target.value }))} /></td>)}
              <td data-hint={e.length ? 'bad' : undefined}>{e.length ? e.map((x) => t(x)).join(', ') : r.base?.sku ? t('mx_linked_to', { sku: r.base.sku }) : '-'}</td>
              <td><Drop label={t('mx_drop_line', { n: i + 1 })} go={() => onChange((x) => x.filter((y) => y.key !== r.key))} /></td>
            </tr>
          );
        })}
      </tbody>
    </table></div>
  );
}
