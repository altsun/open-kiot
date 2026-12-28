// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 02:02 AM Johnny Chu - Chu Hoàng Anh] L4-LECH-TON — VIEW phần quản lý của mục Chênh lệch tồn: công tắc chặn bán và nạp bản đối chiếu.
import { useState } from 'react';
import { Btn } from '@bizcity/web-shell/ui-kit';
import { useFresh } from '../../controller/useFresh';
import { useSend } from '../../controller/useSend';
import { newId } from '../../model/http';
import { cashierError } from '../../model/sale/errors';
import { readCodes, readRef, type DiffRule, type RefLoaded, type RefUpload, type StockDiffApi } from '../../model/settings/stock-diff';
import { sendNote } from '../send-note';
import { Waiting } from '../stock/parts';
import type { SectionProps } from './SettingsPage';

type P = SectionProps & { api: StockDiffApi; onDone: () => void };
const at = (iso: string) => new Date(iso).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' });

export function StockDiffAdmin(p: P) {
  const { api, canEdit, t, f } = p, r = useFresh('lech-ton-luat', () => api.rule());
  if (!r.data) return <Waiting error={r.error} title="ld_failed" retry={r.again} t={t} f={f} />;
  return <><Rule key={r.data.changed_at ?? ''} now={r.data} saved={() => { r.again(); p.onDone(); }} {...p} />{canEdit ? <Upload {...p} /> : null}</>;
}

function Rule({ now, saved, api, canEdit, t, f }: P & { now: DiffRule; saved: () => void }) {
  const [enabled, setEnabled] = useState(now.enabled), [scope, setScope] = useState(now.scope), [codes, setCodes] = useState(now.branches.join(', ')), [allDay, setAllDay] = useState(now.all_day);
  const [busy, setBusy] = useState(false), [bad, setBad] = useState('');
  const save = async () => {
    setBusy(true); setBad('');
    try { await api.setRule({ enabled, scope, branches: readCodes(codes), all_day: allDay }, newId()); saved(); } catch (e) { setBad(cashierError(e, [], t, f).title); } finally { setBusy(false); }
  };
  return (
    <form className="ks-form" aria-label={t('ld_rule')} onSubmit={(e) => { e.preventDefault(); if (!busy) void save(); }}>
      <h3>{t('ld_rule')}</h3>
      <fieldset disabled={!canEdit || busy}>
        <label className="ks-check"><input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} /> {t('ld_on')}</label>
        <label>{t('ld_scope')}<select value={scope} onChange={(e) => setScope(e.target.value as DiffRule['scope'])}><option value="all">{t('ld_scope_all')}</option><option value="selected">{t('ld_scope_selected')}</option></select></label>
        <label>{t('ld_branches')}<input value={codes} autoComplete="off" onChange={(e) => setCodes(e.target.value)} /></label>
        <label className="ks-check"><input type="checkbox" checked={allDay} onChange={(e) => setAllDay(e.target.checked)} /> {t('ld_all_day')}</label>
      </fieldset>
      {now.changed_at ? <p><small>{t('ld_by', { by: now.by, at: at(now.changed_at) })}</small></p> : null}
      {bad ? <p role="alert">{bad}</p> : null}
      {canEdit ? <Btn type="submit" tone="primary" disabled={busy}>{t('dc_save')}</Btn> : <p><small>{t('st_read_only')}</small></p>}
    </form>
  );
}

function Upload({ api, scope, onDone, t, f }: P) {
  const [source, setSource] = useState(''), [taken, setTaken] = useState(''), [text, setText] = useState(''), [got, setGot] = useState<RefLoaded | null>(null);
  const x = useSend<RefUpload, RefLoaded>(`${scope}:ban-doi-chieu`, (b, key) => api.upload(b, key), (r) => { setGot(r); setText(''); onDone(); });
  const { rows, bad } = readRef(text), ready = source.trim() !== '' && taken !== '' && rows.length > 0 && bad.length === 0, err = sendNote(x, t, f);
  const submit = () => { if (x.held) void x.submit(x.held.body); else if (ready) { setGot(null); void x.submit({ source: source.trim(), taken_at: `${taken.length === 16 ? `${taken}:00` : taken}+07:00`, lines: rows }); } };
  return (
    <form className="ks-form ks-text" aria-label={t('ld_upload')} onSubmit={(e) => { e.preventDefault(); submit(); }}>
      <h3>{t('ld_upload')}</h3>
      <fieldset disabled={x.busy || x.held !== null}>
        <label>{t('ld_source')}<input value={source} maxLength={200} autoComplete="off" onChange={(e) => setSource(e.target.value)} /></label>
        <label>{t('ld_taken')}<input type="datetime-local" value={taken} onChange={(e) => setTaken(e.target.value)} /></label>
        <label>{t('ld_paste')}<textarea rows={6} value={text} onChange={(e) => { setText(e.target.value); setGot(null); }} /></label>
      </fieldset>
      {text.trim() ? <p><small>{t('ld_rows', { n: rows.length, kho: new Set(rows.map((r) => r.kho)).size })}</small></p> : null}
      {bad.slice(0, 3).map((b) => <p key={b.row} role="alert">{t('ld_bad', { row: b.row, text: b.text })}</p>)}
      {err ? <p role="alert">{err}</p> : null}
      {got ? <p role="status">{t('ld_loaded', { n: got.line_count, khos: got.khos.join(', ') })}{got.unknown.length ? ` ${t('ld_unknown', { n: got.unknown.length, codes: got.unknown.slice(0, 10).join(', ') })}` : ''}</p> : null}
      <Btn type="submit" tone="primary" disabled={x.busy || !x.ready || (!x.held && !ready)}>{x.held ? t('send_again') : t('ld_send')}</Btn>
    </form>
  );
}
