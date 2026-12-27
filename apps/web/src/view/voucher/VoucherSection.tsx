// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 02:37 AM Johnny Chu - Chu Hoàng Anh] L2-VOUCHER-MAN — VIEW mục Voucher ở Thiết lập: danh sách đợt, lập / sửa / ngừng đợt, mở hộp mã. Quyền do máy chủ xét (kiot:gia-sua).
import { useMemo, useState } from 'react';
import { todayIso } from '@bizcity/web-shell/date-model';
import { Btn, State } from '@bizcity/web-shell/ui-kit';
import { useLoaded } from '../../controller/useLoaded';
import { cashierError } from '../../model/sale/errors';
import { showMoney } from '../../model/sale/money';
import { campaignBody, campaignForm, voucherAdminApi, type Campaign } from '../../model/voucher/admin';
import type { SectionProps } from '../settings/SettingsPage';
import { CampaignSheet } from './CampaignSheet';
import { CodesSheet } from './CodesSheet';
import { ReportSheet } from './ReportSheet';

type Open = { edit: Campaign | null } | { codes: Campaign } | { report: Campaign } | null;

export function VoucherSection({ call, quay, canEdit, t, f }: SectionProps) {
  const api = useMemo(() => voucherAdminApi(call), [call]), [text, setText] = useState(''), [q, setQ] = useState(''), [turn, setTurn] = useState(0), [open, setOpen] = useState<Open>(null), [note, setNote] = useState<{ ok: boolean; text: string } | null>(null), [busy, setBusy] = useState(false);
  const { got } = useLoaded<Campaign[]>(JSON.stringify(['dot-voucher', q, turn]), () => api.list(q)), reread = () => setTurn((n) => n + 1);
  const toggle = async (c: Campaign) => {
    const r = campaignBody({ ...campaignForm(c), status: c.status === 'active' ? 'stopped' : 'active' }, {}, c.auto_rule);
    if ('bad' in r || busy) return;
    setBusy(true); setNote(null);
    try { const s = await api.save(r.body, c.id); setNote({ ok: true, text: t(s.status === 'active' ? 'va_resumed' : 'va_stopped', { code: s.code }) }); reread(); } catch (e) { setNote({ ok: false, text: cashierError(e, [], t, f).title }); } finally { setBusy(false); }
  };
  const off = (c: Campaign) => (c.discount_type === 'percent' ? `${Number(c.discount_value)}%` : showMoney(c.discount_value, f)), day = (d: string) => d.split('-').reverse().join('/');
  if (got && 'error' in got) { const e = cashierError(got.error, [], t, f); return (got.error as { status?: number }).status === 403 ? <State kind="denied" title={t('va_denied')} /> : <State kind="error" error={{ message: e.title, hint: e.hint, code: e.code }} action={<Btn tone="primary" onClick={reread}>{t('retry')}</Btn>} />; }
  return (
    <section aria-label={t('va_title')}>
      <p>{t('va_intro')}</p>
      <form className="ks-filters" onSubmit={(e) => { e.preventDefault(); setQ(text.trim()); }}>
        <input type="search" aria-label={t('va_search')} placeholder={t('va_search')} maxLength={100} value={text} onChange={(e) => setText(e.target.value)} /><Btn type="submit">{t('va_find')}</Btn>
        {canEdit ? <Btn tone="primary" onClick={() => { setNote(null); setOpen({ edit: null }); }}>{t('va_new')}</Btn> : null}
      </form>
      {note ? <p role={note.ok ? 'status' : 'alert'}>{note.text}</p> : null}
      {!got ? <State kind="loading" /> : (
        <div className="ks-lines"><table aria-label={t('va_title')}><thead><tr><th>{t('va_code')}</th><th>{t('va_name')}</th><th>{t('va_type')}</th><th>{t('va_valid')}</th><th>{t('va_counts')}</th><th>{t('va_used_amount')}</th><th /></tr></thead>
          <tbody>{got.data.length ? got.data.map((c) => (
            <tr key={c.id}><td><b>{c.code}</b>{c.status === 'stopped' ? ` · ${t('va_is_stopped')}` : ''}</td><td>{c.name}<br /><small>{t(`va_kind.${c.kind}`)} · {c.issuer === 'brand' ? c.brand_partner : t('va_issuer.shop')}</small></td><td>{off(c)}</td><td>{day(c.valid_from)} – {c.valid_to ? day(c.valid_to) : t('va_forever')}</td>
              <td>{t('va_count_of', { issued: c.stats.issued, used: c.stats.used, active: c.stats.active })}</td><td>{showMoney(c.stats.amount, f)}</td>
              <td><Btn size="sm" aria-label={t('va_codes_of', { code: c.code })} onClick={() => setOpen({ codes: c })}>{t('va_codes')}</Btn> <Btn size="sm" aria-label={t('vr_title', { code: c.code })} onClick={() => setOpen({ report: c })}>{t('vr_open')}</Btn>{canEdit ? <> <Btn size="sm" aria-label={t('va_edit', { code: c.code })} onClick={() => { setNote(null); setOpen({ edit: c }); }}>{t('va_edit_short')}</Btn> <Btn size="sm" disabled={busy} aria-label={t(c.status === 'active' ? 'va_stop_of' : 'va_resume_of', { code: c.code })} onClick={() => void toggle(c)}>{t(c.status === 'active' ? 'va_stop' : 'va_resume')}</Btn></> : null}</td></tr>
          )) : <tr><td colSpan={7}>{t('va_none')}</td></tr>}</tbody></table></div>
      )}
      {open && 'edit' in open ? <CampaignSheet api={api} call={call} quay={quay} today={todayIso()} row={open.edit} onSaved={(c) => { setOpen(null); setNote({ ok: true, text: t('va_saved', { code: c.code }) }); reread(); }} onClose={() => setOpen(null)} t={t} f={f} /> : null}
      {open && 'report' in open ? <ReportSheet api={api} row={open.report} onClose={() => setOpen(null)} t={t} f={f} /> : null}
      {open && 'codes' in open ? <CodesSheet api={api} row={open.codes} onClose={() => { setOpen(null); reread(); }} t={t} f={f} /> : null}
    </section>
  );
}
