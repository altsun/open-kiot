// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 04:49 PM Johnny Chu - Chu Hoàng Anh] L4-MAN-XDC — VIEW hộp lập phiếu và hộp chi tiết phiếu xuất điều chỉnh. ADAPT open-pos@104b3075:react/src/features/khoTonXuat/AdjustmentExportPage.tsx (CreateDialog, DetailDialog); nút huỷ phiếu là phần thêm của Kiot, dành cho người có quyền huỷ.
import { useRef, useState } from 'react';
import { dateTime } from '@bizcity/web-shell/format';
import { Btn, Sheet } from '@bizcity/web-shell/ui-kit';
import { useSend } from '../../controller/fund/useFund';
import { useFresh } from '../../controller/useFresh';
import { showQty } from '../../model/sale/money';
import { firstReason, issueError, issueSheet, issueTotal } from '../../model/stock/issue';
import type { IssueApi } from '../../model/stock/issue-api';
import { addLine, readyLines, type Line } from '../../model/stock/lines';
import { sheetFile } from '../../model/stock/sheet';
import { saveFile } from '../save-file';
import { DocLines } from './DocLines';
import { Finder } from './Finder';
import { Empty, Qty, Waiting } from './parts';
import type { TabProps } from './StockPage';

type P = TabProps & { api: IssueApi; onClose: () => void };

export function IssueForm({ v, api, onDone, onClose, t, f }: P & { onDone: (no: string) => void }) {
  const o = useFresh(`lap:${v.branch}`, () => api.options(v.branch));
  const [reason, setReason] = useState('');
  const [note, setNote] = useState('');
  const [lines, setLines] = useState<Line[]>([]);
  const [asked, setAsked] = useState(false);
  const no = useRef('');
  const { busy, error, send } = useSend(() => onDone(no.current));
  const reasons = o.data?.reasons ?? [], code = reason || firstReason(reasons), ready = readyLines(lines, f);
  const issue = ready.bad.length ? t('st_bad_qty', { skus: ready.bad.join(', ') }) : ready.lines.length === 0 ? t('st_need_line') : null;
  const submit = () => { setAsked(true); if (!issue && o.data) void send((key) => api.create(v.branch, { reason_code: code, note: note.trim(), lines: ready.lines }, key).then((d) => { no.current = d.issue_no; })); };
  return (
    <Sheet open title={t('st_issue_new')} busy={busy} onClose={onClose} error={error ? issueError(error, lines, t, f) : asked ? issue : null}
      footer={<><Btn onClick={onClose} disabled={busy}>{t('cancel')}</Btn><Btn type="submit" form="st-issue" tone="primary" disabled={busy || !o.data}>{t(busy ? 'st_issue_saving' : 'st_issue_save')}</Btn></>}>
      <form id="st-issue" className="ks-form ks-text st-form" onSubmit={(x) => { x.preventDefault(); submit(); }}>
        {!o.data ? <Waiting error={o.error} title="st_issue_options_failed" retry={o.again} t={t} f={f} /> : (
          <>
            <label>{t('st_doc_code')}<input readOnly value={o.data.code_preview} /></label>
            <label>{t('st_reason')}<select value={code} onChange={(x) => setReason(x.target.value)}>{reasons.map((r) => <option key={r.code} value={r.code}>{r.label ? `${r.code} - ${r.label}` : r.code}</option>)}</select></label>
            <label>{t('st_note')}<textarea rows={2} maxLength={1000} placeholder={t('st_issue_note_ph')} value={note} onChange={(x) => setNote(x.target.value)} /></label>
            <Finder find={(q) => api.items(v.branch, q)} scope={`xdc:${v.branch}`} onPick={(x) => setLines((ls) => addLine(ls, x, f))} t={t} f={f} />
            <DocLines lines={lines} onChange={setLines} t={t} f={f} />
          </>
        )}
      </form>
    </Sheet>
  );
}

export function IssueDetail({ v, api, of, onCancelled, onClose, t, f }: P & { of: string; onCancelled: (no: string) => void }) {
  const r = useFresh(`xdc:${of}`, () => api.get(of)), d = r.data;
  const [asking, setAsking] = useState(false);
  const [why, setWhy] = useState('');
  const { busy, error, send } = useSend(() => onCancelled(d?.issue_no ?? ''));
  const canCancel = d?.status === 'approved' && Boolean(v.who?.permissions?.includes('kiot:xuat-dc-huy'));
  return (
    <Sheet open title={d ? t('st_issue_title', { code: d.issue_no }) : t('st_doc_detail')} busy={busy} onClose={onClose} error={error ? issueError(error, [], t, f) : null}
      footer={<>{canCancel && !asking ? <Btn tone="danger" onClick={() => setAsking(true)}>{t('st_issue_cancel')}</Btn> : null}{asking ? <Btn type="submit" form="st-issue-cancel" tone="danger" disabled={busy || why.trim() === ''}>{t('st_issue_cancel_yes')}</Btn> : null}<Btn onClick={onClose} disabled={busy}>{t('st_close')}</Btn></>}>
      {!d ? <Waiting error={r.error} title="st_doc_failed" retry={r.again} t={t} f={f} /> : (
        <>
          <p>{t('st_status')}: <b>{d.status_label}</b> · {t('st_created')}: {dateTime(d.created_at, f)}</p>
          <p>{t('st_reason')}: {d.reason_label}</p><p>{t('st_note')}: {d.note || '-'}</p>
          {d.cancel_reason ? <p>{t('st_cancel_reason')}: {d.cancel_reason}</p> : null}
          {asking ? <form id="st-issue-cancel" className="ks-form ks-text" onSubmit={(x) => { x.preventDefault(); if (why.trim()) void send((key) => api.cancel(d.issue_ref, why.trim(), key)); }}><p className="ks-warn">{t('st_issue_cancel_text')}</p><label>{t('st_cancel_reason')}<input autoFocus maxLength={500} value={why} onChange={(x) => setWhy(x.target.value)} /></label></form> : null}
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
