// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 03:27 AM Johnny Chu - Chu Hoàng Anh] L2-KM-MAN — VIEW mục Khuyến mại ở Thiết lập: danh sách chương trình, lập, sửa, bật, tắt, lưu trữ. Quyền do máy chủ xét (kiot:gia-sua).
import { useMemo, useState } from 'react';
import { Btn, State } from '@bizcity/web-shell/ui-kit';
import { useLoaded } from '../../controller/useLoaded';
import { newId } from '../../model/http';
import { bodyOf, promoAdminApi, type ListStatus, type Promo } from '../../model/promo-admin/program';
import { saleApi } from '../../model/sale/api';
import { cashierError } from '../../model/sale/errors';
import type { SaleSource } from '../../model/sale/extras';
import { showMoney } from '../../model/sale/money';
import type { SectionProps } from '../settings/SettingsPage';
import { PromoSheet } from './PromoSheet';

export function PromoSection({ call, quay, canEdit, t, f }: SectionProps) {
  const api = useMemo(() => promoAdminApi(call), [call]), [text, setText] = useState(''), [q, setQ] = useState(''), [status, setStatus] = useState<ListStatus>('all'), [turn, setTurn] = useState(0);
  const [open, setOpen] = useState<{ row: Promo | null } | null>(null), [drop, setDrop] = useState<string | null>(null), [note, setNote] = useState<{ ok: boolean; text: string } | null>(null), [busy, setBusy] = useState(false);
  const { got } = useLoaded(JSON.stringify(['km', q, status, turn]), () => api.list(q, status)), sources = useLoaded<SaleSource[]>('km-nguon-ban', () => saleApi(call).sources()).got, reread = () => setTurn((n) => n + 1);
  const run = async (job: () => Promise<Promo>, done: string) => {
    if (busy) return;
    setBusy(true); setNote(null);
    try { await job(); setNote({ ok: true, text: done }); } catch (e) { setNote({ ok: false, text: cashierError(e, [], t, f).title }); } finally { setBusy(false); setDrop(null); reread(); }
  };
  if (got && 'error' in got) { const e = cashierError(got.error, [], t, f); return <State kind="error" error={{ message: e.title, hint: e.hint, code: e.code }} action={<Btn tone="primary" onClick={reread}>{t('la_reload')}</Btn>} />; }
  const day = (at: string | null) => (at ? new Date(at).toLocaleDateString(f.locale, { timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit', year: 'numeric' }) : t('la_forever'));
  return (
    <section aria-label={t('pa_title')}>
      <p>{t('pa_intro')}</p>
      <form className="ks-filters" onSubmit={(e) => { e.preventDefault(); setQ(text.trim()); }}>
        <input type="search" aria-label={t('pa_search')} placeholder={t('pa_search')} maxLength={100} value={text} onChange={(e) => setText(e.target.value)} /><Btn type="submit">{t('va_find')}</Btn>
        <label>{t('la_state')}<select value={status} onChange={(e) => setStatus(e.target.value as ListStatus)}>{(['all', 'active', 'inactive', 'archived'] as const).map((s) => <option key={s} value={s}>{t(`pa_st.${s}`)}</option>)}</select></label>
        {canEdit ? <Btn tone="primary" onClick={() => { setNote(null); setOpen({ row: null }); }}>{t('pa_new')}</Btn> : null}
      </form>
      {note ? <p role={note.ok ? 'status' : 'alert'}>{note.text}</p> : null}
      {!got ? <State kind="loading" /> : (
        <div className="ks-lines"><table aria-label={t('pa_title')}><thead><tr><th>{t('pa_code')}</th><th>{t('pa_name')}</th><th>{t('la_valid')}</th><th>{t('la_state')}</th><th>{t('pa_used')}</th><th /></tr></thead>
          <tbody>{got.data.items.length ? got.data.items.map((p) => (
            <tr key={p.id}><td><b>{p.code}</b></td><td>{p.name}<br /><small>{t(`pa_kind.${p.kind}`)}</small></td><td>{p.start_at || p.end_at ? `${day(p.start_at)} – ${day(p.end_at)}` : t('la_forever')}</td><td>{t(p.archived ? 'pa_st.archived' : p.active ? 'la_on' : 'la_off')}</td>
              <td>{t('pa_used_of', { n: p.used_total, money: showMoney(p.used_discount, f) })}{p.budget_level ? <><br /><small>{t(`pa_budget.${p.budget_level}`)}</small></> : null}</td>
              <td>{!canEdit || p.archived ? null : drop === p.id ? <><Btn size="sm" tone="danger" disabled={busy} onClick={() => void run(() => api.archive(p.id), t('pa_archived', { code: p.code }))}>{t('pa_archive_yes', { code: p.code })}</Btn> <Btn size="sm" onClick={() => setDrop(null)}>{t('va_keep')}</Btn></> : <>
                <Btn size="sm" aria-label={t('pa_edit', { code: p.code })} onClick={() => { setNote(null); setOpen({ row: p }); }}>{t('la_edit_short')}</Btn>{' '}
                <Btn size="sm" disabled={busy} aria-label={t(p.active ? 'la_turn_off_of' : 'la_turn_on_of', { code: p.code })} onClick={() => void run(() => api.save({ ...bodyOf(p), active: !p.active }, p, newId()), t(p.active ? 'la_turned_off' : 'la_turned_on', { code: p.code }))}>{t(p.active ? 'la_turn_off' : 'la_turn_on')}</Btn>{' '}
                <Btn size="sm" aria-label={t('pa_archive_of', { code: p.code })} onClick={() => setDrop(p.id)}>{t('pa_archive')}</Btn></>}</td></tr>
          )) : <tr><td colSpan={6}>{t('la_none')}</td></tr>}</tbody></table>{got.data.next ? <p>{t('pa_more')}</p> : null}</div>
      )}
      {open ? <PromoSheet api={api} call={call} quay={quay} sources={sources && 'data' in sources ? sources.data : []} row={open.row} onSaved={(p) => { setOpen(null); setNote({ ok: true, text: t('la_saved', { code: p.code }) }); reread(); }} onClose={() => { setOpen(null); reread(); }} t={t} f={f} /> : null}
    </section>
  );
}
