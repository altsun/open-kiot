// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 11:49 PM Johnny Chu - Chu Hoàng Anh] L2-ONLINE-MAN — VIEW các việc phụ của một đơn online: huỷ theo loại, hẹn lại, nhắn khách bằng câu mẫu, duyệt yêu cầu, xử lý khiếu nại.
import { useState } from 'react';
import { Btn, Chip, Sheet } from '@bizcity/web-shell/ui-kit';
import { onlineCancelKinds, type OnlineCancelKind } from '@open-kiot/retail-kernel';
import type { useOnlineWrite } from '../../controller/online/useOnline';
import type { Complaint, OnlineDetail, OnlineRequest } from '../../model/online/api';
import { appointmentIso, localInput, NOTICES, QUICK_REASONS, requestText, shortTime } from '../../model/online/text';
import { cashierError } from '../../model/sale/errors';
import { topOnly } from '../top-only';
import { Box, FileLink, type OlProps } from './parts';

type W = ReturnType<typeof useOnlineWrite>;
interface P extends OlProps { o: OnlineDetail; w: W; onClose: () => void }
const fail = (w: W, { t, f }: Pick<OlProps, 't' | 'f'>) => { if (!w.error) return null; const e = cashierError(w.error, [], t, f); return [e.title, e.hint].filter(Boolean).join('. '); };

export function CancelSheet({ o, w, onClose, t, f }: P) {
  const kinds = onlineCancelKinds(o.status), [kind, setKind] = useState<OnlineCancelKind>(kinds[0] ?? 'shop'), [reason, setReason] = useState(''), short = reason.trim().length < 3;
  return (
    <Sheet open title={t('ol_cancel_title', { code: o.code })} onClose={topOnly(onClose)} error={fail(w, { t, f })}
      footer={<><Btn onClick={onClose}>{t('o_close')}</Btn><Btn tone="danger" disabled={short || w.busy} title={short ? t('ol_reason_short') : undefined} onClick={() => void w.run('cancel', { id: o.id, kind, reason: reason.trim() }).then((ok) => { if (ok) onClose(); })}>{t('ol_cancel')}</Btn></>}>
      <div className="ol-form">
        <div className="ks-chips" role="group" aria-label={t('ol_cancel_kind')}>{kinds.map((k) => <Chip key={k} on={k === kind} onClick={() => setKind(k)}>{t(`ol_k.${k}`)}</Chip>)}</div>
        <p className={kind === 'bom' ? 'ks-err' : undefined}>{t(`ol_kh.${kind}`)}</p>
        <label className="bz-field">{t('ol_reason')}<input autoFocus maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} /></label>
        <div className="ks-chips">{QUICK_REASONS[kind].map((k) => <Btn key={k} size="sm" onClick={() => setReason(t(k))}>{t(k)}</Btn>)}</div>
      </div>
    </Sheet>
  );
}
export function RescheduleSheet({ o, w, onClose, t, f }: P) {
  const old = o.appointment_at ? Date.parse(o.appointment_at) : 0, [at, setAt] = useState(() => localInput(old > Date.now() ? old : Date.now() + 3_600_000)), [note, setNote] = useState(o.appointment_note), r = appointmentIso(at, Date.now());
  return (
    <Sheet open title={t('ol_resched_title', { code: o.code })} onClose={topOnly(onClose)} error={fail(w, { t, f })}
      footer={<><Btn onClick={onClose}>{t('o_close')}</Btn><Btn tone="primary" disabled={'error' in r || w.busy} onClick={() => { if ('iso' in r) void w.run('reschedule', { id: o.id, at: r.iso, note: note.trim() }).then((ok) => { if (ok) onClose(); }); }}>{t('ol_resched')}</Btn></>}>
      <div className="ol-form">
        <small>{t('ol_resched_hint')}</small>
        <label className="bz-field">{t('ol_at')}<input type="datetime-local" autoFocus value={at} onChange={(e) => setAt(e.target.value)} /></label>
        <label className="bz-field">{t('ol_note')}<input maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} /></label>
        {'error' in r ? <p className="ks-err" role="alert">{t(r.error)}</p> : null}
      </div>
    </Sheet>
  );
}
/** Chỉ chọn câu mẫu; xem lại đúng câu khách nhận rồi mới gửi. */
export function NoticeBox({ o, w, t }: Pick<P, 'o' | 'w' | 't'>) {
  const [key, setKey] = useState(''), [item, setItem] = useState(''), tpl = NOTICES.find((n) => n.key === key), text = tpl && (!tpl.item || item) ? tpl.text(item) : '', reset = () => { setKey(''); setItem(''); };
  return (
    <Box title={t('ol_notice')}>
      <div className="ks-chips">{NOTICES.map((n) => <Chip key={n.key} on={n.key === key} onClick={() => { setKey(n.key === key ? '' : n.key); setItem(''); }}>{t(`ol_t.${n.key}`)}</Chip>)}</div>
      {tpl?.item ? <select aria-label={t('ol_out_item')} value={item} onChange={(e) => setItem(e.target.value)}><option value="">{t('ol_pick_item')}</option>{[...new Set(o.lines.map((l) => l.name || l.sku))].map((x) => <option key={x} value={x}>{x}</option>)}</select> : null}
      {text ? <div className="ol-preview"><small>{t('ol_will_get')}</small><q data-testid="ol-notice">{text}</q><div className="ks-chips"><Btn size="sm" onClick={reset}>{t('ol_never_mind')}</Btn><Btn size="sm" tone="primary" disabled={w.busy} onClick={() => void w.run('notice', { id: o.id, text, topic: tpl!.topic }).then((ok) => { if (ok) reset(); })}>{t('ol_send')}</Btn></div></div> : null}
    </Box>
  );
}
export function RequestRow({ o, r, w, t }: Pick<P, 'o' | 'w' | 't'> & { r: OnlineRequest }) {
  const act = (accept: boolean) => void w.run('request', { id: o.id, request_id: r.id, accept });
  return <div className="ol-line"><span>{shortTime(r.created_at)} · {requestText(r, t)}</span><Btn size="sm" tone="primary" disabled={w.busy} onClick={() => act(true)}>{t('ol_accept')}</Btn><Btn size="sm" disabled={w.busy} onClick={() => act(false)}>{t('ol_reject')}</Btn></div>;
}
export function ComplaintRow({ api, o, c, w, t, f }: Omit<P, 'onClose'> & { c: Complaint }) {
  const [result, setResult] = useState(c.result), short = result.trim().length < 3, set = (status: 'processing' | 'resolved') => void w.run('complaint', { id: o.id, complaint_id: c.id, status, result: result.trim() });
  return (
    <div className="ol-complaint">
      <span><b>{t(`ol_ck.${c.kind}`)}</b> · {shortTime(c.created_at)} · {t(`ol_cs.${c.status}`)}</span><p>{c.content}</p>
      <div className="ks-chips">{c.files.map((x) => <FileLink key={x.id} api={api} orderId={o.id} fileId={x.id} label={t('ol_view_file', { name: x.name })} t={t} f={f} />)}</div>
      {c.status === 'resolved' ? <p>{t('ol_result')}: {c.result}</p> : <>
        <label className="bz-field">{t('ol_result')}<input value={result} maxLength={2000} placeholder={t('ol_result_ph')} onChange={(e) => setResult(e.target.value)} /></label>
        <div className="ks-chips">{c.status === 'new' ? <Btn size="sm" disabled={w.busy} onClick={() => set('processing')}>{t('ol_cs.processing')}</Btn> : null}<Btn size="sm" tone="primary" disabled={w.busy || short} title={short ? t('ol_result_short') : undefined} onClick={() => set('resolved')}>{t('ol_cs.resolved')}</Btn></div></>}
    </div>
  );
}
