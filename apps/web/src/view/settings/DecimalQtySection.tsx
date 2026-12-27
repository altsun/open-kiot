// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 02:10 AM Johnny Chu - Chu Hoàng Anh] L1-SO-LE — VIEW mục Bán số lẻ: bật tắt kèm lý do, tìm hàng rồi đánh dấu từng ĐVT.
import { useMemo, useState } from 'react';
import { Btn, State } from '@bizcity/web-shell/ui-kit';
import { useLoaded } from '../../controller/useLoaded';
import { cashierError } from '../../model/sale/errors';
import { showQty } from '../../model/sale/money';
import { PER_PAGE, decimalQtyApi, type DecimalPage } from '../../model/settings/decimal-qty';
import type { SectionProps } from './SettingsPage';

export function DecimalQtySection({ call, canEdit, t, f }: SectionProps) {
  const api = useMemo(() => decimalQtyApi(call), [call]), [text, setText] = useState(''), [find, setFind] = useState({ q: '', page: 1 }), [turn, setTurn] = useState(0);
  const [next, setNext] = useState<boolean | null>(null), [reason, setReason] = useState(''), [busy, setBusy] = useState(false), [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const { got } = useLoaded<DecimalPage>(JSON.stringify([find, turn]), () => api.list(find.q, find.page));
  /** Trang vừa thấy, để đánh dấu một ô thì bảng không nháy. */
  const [last, setLast] = useState<DecimalPage | null>(null);
  if (got && 'data' in got && got.data !== last) setLast(got.data);
  const write = async (job: () => Promise<unknown>, done: string, after?: () => void) => {
    if (busy) return;
    setBusy(true); setNote(null);
    try { await job(); after?.(); setNote({ ok: true, text: done }); setTurn((n) => n + 1); } catch (e) {
      const x = cashierError(e, [], t, f);
      setNote({ ok: false, text: [x.title, x.hint].filter(Boolean).join('. ') });
    } finally { setBusy(false); }
  };
  if (got && 'error' in got) { const e = cashierError(got.error, [], t, f); return <State kind="error" error={{ message: e.title, hint: e.hint, code: e.code }} action={<Btn tone="primary" onClick={() => setTurn((n) => n + 1)}>{t('retry')}</Btn>} />; }
  const d = got?.data ?? last;
  if (!d) return <State kind="loading" />;
  const want = next ?? d.on, pages = Math.max(1, Math.ceil(d.total / PER_PAGE));
  return (
    <section aria-label={t('dq_title')}>
      <p>{t('dq_intro')}</p>
      <form className="ks-form" onSubmit={(e) => { e.preventDefault(); void write(() => api.turn(want, reason), t(want ? 'dq_saved_on' : 'dq_saved_off'), () => { setNext(null); setReason(''); }); }}>
        {[false, true].map((on) => <label key={String(on)}><input type="radio" name="decimal-qty" checked={want === on} disabled={!canEdit || busy} onChange={() => { setNext(on); setNote(null); }} /> {t(on ? 'dq_on' : 'dq_off')}</label>)}
        {canEdit && want !== d.on ? <label>{t('ei_issuer_reason')}<input value={reason} maxLength={500} autoComplete="off" onChange={(e) => setReason(e.target.value)} /></label> : null}
        {canEdit ? <Btn type="submit" tone="primary" disabled={busy || want === d.on || reason.trim().length < 3}>{t('dc_save')}</Btn> : <p><small>{t('st_read_only')}</small></p>}
      </form>
      {note ? <p role={note.ok ? 'status' : 'alert'}>{note.text}</p> : null}
      <h3>{t('dq_units')}</h3>
      <form className="ks-filters" onSubmit={(e) => { e.preventDefault(); setFind({ q: text, page: 1 }); }}>
        <input type="search" aria-label={t('dq_find')} placeholder={t('dq_find')} maxLength={100} value={text} onChange={(e) => setText(e.target.value)} /><Btn type="submit">{t('nq_go')}</Btn>
      </form>
      <p><small>{t(find.q.trim() ? 'dq_found' : 'dq_marked', { n: d.total })}</small></p>
      <div className="ks-lines"><table aria-label={t('dq_units')}><thead><tr><th>{t('sku')}</th><th>{t('item')}</th><th>{t('unit')}</th><th className="ks-num">{t('dq_ratio')}</th><th>{t('dq_allow')}</th></tr></thead>
        <tbody>{d.items.length ? d.items.map((x) => (
          <tr key={`${x.item_id}|${x.unit}`}><td><b>{x.sku}</b></td><td>{x.name}</td><td>{x.unit}</td><td className="ks-num">{showQty(x.ratio, f)}</td>
            <td><input type="checkbox" aria-label={t('dq_allow_of', { name: x.name, unit: x.unit })} checked={x.allowed} disabled={!canEdit || busy} onChange={() => void write(() => api.mark(x, !x.allowed), t(x.allowed ? 'dq_unmarked' : 'dq_marked_one', { name: x.name, unit: x.unit }))} /></td></tr>
        )) : <tr><td colSpan={5}>{t(find.q.trim() ? 'none_found' : 'dq_none')}</td></tr>}</tbody></table></div>
      {pages > 1 ? <nav aria-label={t('nq_pages')}><Btn size="sm" disabled={d.page <= 1} onClick={() => setFind({ ...find, page: d.page - 1 })}>{t('nq_prev')}</Btn><Btn size="sm" disabled={d.page >= pages} onClick={() => setFind({ ...find, page: d.page + 1 })}>{t('nq_next')}</Btn> <span>{t('dq_page', { page: d.page, pages })}</span></nav> : null}
    </section>
  );
}
