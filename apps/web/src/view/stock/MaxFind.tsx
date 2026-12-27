// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 07:13 PM Johnny Chu - Chu Hoàng Anh] L4-MAN-DM — VIEW ô tìm mã xổ xuống bảng: gõ thẳng Max mới và ghi chú là vào phiếu. ADAPT open-pos@104b3075:react/src/features/thietLap/MaxSearchDropdown.tsx; thứ tự dòng chốt lúc có kết quả để dòng đang gõ không nhảy.
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { Btn } from '@bizcity/web-shell/ui-kit';
import type { ShellT } from '@bizcity/web-shell/i18n-core';
import { useFind } from '../../controller/stock/useStock';
import { cashierError } from '../../model/sale/errors';
import { showQty, type Fmt } from '../../model/sale/money';
import { foundRows, type HaveRow } from '../../model/stock/max';
import type { Suggest } from '../../model/stock/max-api';
import { Warn } from './MaxRows';
import { Empty } from './parts';

export function MaxFind({ rows, find, scope, onType, t, f }: { rows: readonly HaveRow[]; find: (q: string) => Promise<Suggest[]>; scope: string; onType: (r: HaveRow) => void; t: ShellT; f: Fmt }) {
  const [text, setText] = useState(''), [open, setOpen] = useState(false), box = useRef<HTMLDivElement>(null), s = useFind(scope, text, find), show = open && text.trim() !== '';
  useEffect(() => {
    if (!open) return;
    const off = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', off);
    return () => document.removeEventListener('mousedown', off);
  }, [open]);
  const order = useMemo(() => foundRows(s.rows ?? [], rows).map((r) => r.item_id), [s.rows]); // eslint-disable-line react-hooks/exhaustive-deps -- chốt thứ tự lúc có kết quả
  const now = new Map(foundRows(s.rows ?? [], rows).map((r) => [r.item_id, r])), view = order.map((id) => now.get(id)).filter((r) => r !== undefined);
  const go = (i: number) => box.current?.querySelector<HTMLInputElement>(i < 0 ? 'input[type="search"]' : `input[data-row="${i}"]`)?.focus();
  const keys = (e: KeyboardEvent, i: number) => {
    if (e.key === 'Escape') { e.preventDefault(); setOpen(false); go(-1); return; }
    const to = e.key === 'Enter' || e.key === 'ArrowDown' ? i + 1 : e.key === 'ArrowUp' ? i - 1 : null;
    if (to !== null) { e.preventDefault(); if (i < 0) setOpen(true); go(to); }
  };
  return (
    <div ref={box} className="st-find st-max-find">
      <label className="bz-field">{t('mx_find_item')}<input type="search" autoComplete="off" aria-expanded={show} placeholder={t('mx_find_item_ph')} value={text} onFocus={() => setOpen(true)} onChange={(e) => { setText(e.target.value); setOpen(true); }} onKeyDown={(e) => keys(e, -1)} /></label>
      {!show ? null : (
        <div role="region" aria-label={t('mx_found')} className="st-max-pop">
          <div className="st-table"><table>
            <thead><tr><th>{t('st_no')}</th><th>{t('st_sku')}</th><th>{t('st_name')}</th><th className="ks-num">{t('mx_now')}</th><th className="ks-num">{t('mx_window')}</th><th className="ks-num">{t('mx_speed')}</th><th>{t('mx_new_max')}</th><th>{t('mx_line_note')}</th><th>{t('mx_warn')}</th></tr></thead>
            <tbody>
              {s.error ? <Empty span={9}>{cashierError(s.error, [], t, f).title}</Empty> : s.rows === null || s.q !== text.trim() ? <Empty span={9}>{t('st_finding')}</Empty> : view.length === 0 ? <Empty span={9}>{t('st_not_found')}</Empty> : null}
              {view.map((r, i) => (
                <tr key={r.item_id}>
                  <td>{i + 1}</td><td><b>{r.sku}</b></td><td>{r.name}</td><td className="ks-num">{showQty(r.current ?? '0', f)}</td><td className="ks-num">{r.days ?? '-'}</td><td className="ks-num">{r.avg && /[1-9]/.test(r.avg) ? showQty(r.avg, f) : '-'}</td>
                  <td><input data-row={i} className="ks-num st-sl" inputMode="decimal" autoComplete="off" aria-label={t('mx_new_max_of', { sku: r.sku })} value={r.text} onChange={(e) => onType({ ...r, text: e.target.value })} onKeyDown={(e) => keys(e, i)} /></td>
                  <td><input autoComplete="off" maxLength={300} aria-label={t('mx_note_line', { sku: r.sku })} value={r.note} onChange={(e) => onType({ ...r, note: e.target.value })} /></td>
                  <Warn r={r} t={t} f={f} />
                </tr>
              ))}
            </tbody>
          </table></div>
          <p>{t('mx_found_help')} <Btn size="sm" onClick={() => setOpen(false)}>{t('mx_fold')}</Btn></p>
        </div>
      )}
    </div>
  );
}
