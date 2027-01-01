// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 04:49 PM Johnny Chu - Chu Hoàng Anh] L4-MAN-XDC — VIEW hộp lập phiếu và hộp chi tiết phiếu xuất điều chỉnh. ADAPT open-pos@104b3075:react/src/features/khoTonXuat/AdjustmentExportPage.tsx (CreateDialog, DetailDialog); nút huỷ phiếu là phần thêm của Kiot, dành cho người có quyền huỷ.
import { useEffect, useRef, useState } from 'react';
import { dateTime } from '@bizcity/web-shell/format';
import { Btn, Sheet } from '@bizcity/web-shell/ui-kit';
import { useFresh } from '../../controller/useFresh';
import { useSend } from '../../controller/useSend';
import { showQty } from '../../model/sale/money';
import { firstReason, issueError, issueSheet, issueTotal } from '../../model/stock/issue';
import type { IssueApi, IssueDraft } from '../../model/stock/issue-api';
import { addLine, readyLines, type Line } from '../../model/stock/lines';
import { sheetFile } from '../../model/stock/sheet';
import { saveFile } from '../save-file';
import { DocLines } from './DocLines';
import { Finder } from './Finder';
import { Empty, Qty, sendNote, Waiting } from './parts';
import type { TabProps } from './StockPage';

type P = TabProps & { api: IssueApi; onClose: () => void };

export function IssueForm({ v, api, onDone, onClose, t, f }: P & { onDone: (no: string) => void }) {
  const o = useFresh(`lap:${v.branch}`, () => api.options(v.branch));
  const [reason, setReason] = useState('');
  const [note, setNote] = useState('');
  const [lines, setLines] = useState<Line[]>([]);
  const [asked, setAsked] = useState(false);
  const no = useRef('');
  // giữ cả các dòng đang thấy: mở lại hộp phải hiện đúng phiếu đã gửi đi
  const s = useSend<{ draft: IssueDraft; lines: Line[] }>(`${v.scope}:xdc:${v.branch ?? ''}`, (b, key) => api.create(v.branch, b.draft, key).then((d) => { no.current = d.issue_no; }), () => onDone(no.current)), { held, busy } = s;
  useEffect(() => { if (held) { setReason(held.body.draft.reason_code); setNote(held.body.draft.note); setLines(held.body.lines); } }, [held]);
  const reasons = o.data?.reasons ?? [], code = reason || firstReason(reasons), ready = readyLines(lines, f);
  const issue = ready.bad.length ? t('st_bad_qty', { skus: ready.bad.join(', ') }) : ready.lines.length === 0 ? t('st_need_line') : null;
  const submit = () => { if (held) { void s.submit(held.body); return; } setAsked(true); if (!issue && o.data) void s.submit({ draft: { reason_code: code, note: note.trim(), lines: ready.lines }, lines }); };
  return (
    <Sheet open title={t('st_issue_new')} busy={busy} onClose={onClose} error={sendNote(s, (e) => issueError(e, lines, t, f), t) ?? (asked ? issue : null)}
      footer={<><span className="ks-sum">{t('st_lines_total', { n: lines.length })}</span><Btn onClick={onClose} disabled={busy}>{t('cancel')}</Btn><Btn type="submit" form="st-issue" tone="primary" disabled={busy || !s.ready || (!held && !o.data)}>{t(busy ? 'st_issue_saving' : held ? 'st_again' : 'st_issue_save')}</Btn></>}>
      <form id="st-issue" className="ks-form ks-text st-form" onSubmit={(x) => { x.preventDefault(); submit(); }}>
        {!o.data && !held ? <Waiting error={o.error} title="st_issue_options_failed" retry={o.again} t={t} f={f} /> : (
          <fieldset className="st-plain" disabled={held !== null}>
            <label>{t('st_doc_code')}<input readOnly value={o.data?.code_preview ?? ''} /></label>
            <label>{t('st_reason')}<select value={code} onChange={(x) => setReason(x.target.value)}>{(reasons.length ? reasons : [{ code, label: '' }]).map((r) => <option key={r.code} value={r.code}>{r.label ? `${r.code} - ${r.label}` : r.code}</option>)}</select></label>
            <label>{t('st_note')}<textarea rows={2} maxLength={1000} placeholder={t('st_issue_note_ph')} value={note} onChange={(x) => setNote(x.target.value)} /></label>
            {held ? null : <Finder find={(q) => api.items(v.branch, q)} scope={`xdc:${v.branch}`} onPick={(x) => setLines((ls) => addLine(ls, x, f))} t={t} f={f} />}
            <DocLines lines={lines} onChange={setLines} t={t} f={f} />
          </fieldset>
        )}
      </form>
    </Sheet>
  );
}

export function IssueDetail({ v, api, of, onCancelled, onClose, t, f }: P & { of: string; onCancelled: (no: string) => void }) {
  const r = useFresh(`xdc:${of}`, () => api.get(of)), d = r.data;
  const [asking, setAsking] = useState(false);
  const [why, setWhy] = useState('');
  const s = useSend<{ reason: string }>(`${v.scope}:xdc-huy:${of}`, (b, key) => api.cancel(of, b.reason, key), () => onCancelled(d?.issue_no ?? '')), { held, busy } = s;
  useEffect(() => { if (held) setWhy(held.body.reason); }, [held]);
  const ask = asking || held !== null, canCancel = d?.status === 'approved' && Boolean(v.who?.permissions?.includes('kiot:xuat-dc-huy'));
  return (
    <Sheet open title={d ? t('st_issue_title', { code: d.issue_no }) : t('st_doc_detail')} busy={busy} onClose={onClose} error={sendNote(s, (e) => issueError(e, [], t, f), t)}
      footer={<>{canCancel && !ask ? <Btn tone="danger" onClick={() => setAsking(true)}>{t('st_issue_cancel')}</Btn> : null}{ask ? <Btn type="submit" form="st-issue-cancel" tone="danger" disabled={busy || !s.ready || why.trim() === ''}>{t(held ? 'st_again' : 'st_issue_cancel_yes')}</Btn> : null}<Btn onClick={onClose} disabled={busy}>{t('st_close')}</Btn></>}>
      {!d ? <Waiting error={r.error} title="st_doc_failed" retry={r.again} t={t} f={f} /> : (
        <>
          <p>{t('st_status')}: <b>{d.status_label}</b> · {t('st_created')}: {dateTime(d.created_at, f)}</p>
          <p>{t('st_reason')}: {d.reason_label}</p><p>{t('st_note')}: {d.note || '-'}</p>
          {d.cancel_reason ? <p>{t('st_cancel_reason')}: {d.cancel_reason}</p> : null}
          {ask ? <form id="st-issue-cancel" className="ks-form ks-text" onSubmit={(x) => { x.preventDefault(); if (why.trim()) void s.submit(held?.body ?? { reason: why.trim() }); }}><p className="ks-warn">{t('st_issue_cancel_text')}</p><label>{t('st_cancel_reason')}<input autoFocus maxLength={500} disabled={held !== null} value={why} onChange={(x) => setWhy(x.target.value)} /></label></form> : null}
          <p><Btn onClick={() => saveFile(sheetFile(d.issue_no, issueSheet(d, t)))}>{t('fund_excel')}</Btn></p>
          <div className="st-table"><table aria-label={t('st_doc_lines')}>
            <thead><tr><th>{t('st_no')}</th><th>{t('st_sku')}</th><th>{t('st_name')}</th><th className="ks-num">{t('st_sl')}</th><th>{t('st_unit_short')}</th></tr></thead>
            <tbody>{d.lines.length === 0 ? <Empty span={5}>{t('st_doc_empty')}</Empty> : d.lines.map((l, i) => <tr key={l.line_key}><td>{i + 1}</td><td>{l.sku}</td><td>{l.name}</td><Qty v={l.unit_qty} f={f} /><td>{l.unit}</td></tr>)}</tbody>
            <tfoot><tr><td colSpan={3}>{t('st_lines_total', { n: d.lines.length })}</td><td className="ks-num">{showQty(issueTotal(d), f)}</td><td /></tr></tfoot>
          </table></div>
        </>
      )}
    </Sheet>
  );
}
