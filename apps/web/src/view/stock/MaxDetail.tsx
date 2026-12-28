// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 07:13 PM Johnny Chu - Chu Hoàng Anh] L4-MAN-DM — VIEW chi tiết phiếu đăng ký tồn max; nháp của chính mình thì sửa, gửi duyệt, huỷ. ADAPT open-pos@104b3075:react/src/features/thietLap/MaxRequestScreen.tsx (RequestDetail).
import { useState } from 'react';
import { dateTime } from '@bizcity/web-shell/format';
import { Btn, Confirm } from '@bizcity/web-shell/ui-kit';
import { useMaxDoc } from '../../controller/stock/useMax';
import { useCanApprove, type ReviewAct } from '../../controller/stock/useMaxReview';
import { cashierError } from '../../model/sale/errors';
import { showQty } from '../../model/sale/money';
import { DETAIL, detailCells, detailSheet, ownDraft } from '../../model/stock/max';
import type { MaxDoc } from '../../model/stock/max-api';
import { reviewable } from '../../model/stock/max-review';
import { sheetFile } from '../../model/stock/sheet';
import { saveFile } from '../save-file';
import { MaxReview } from './MaxReview';
import { Empty, sendNote, Stale, Waiting } from './parts';
import type { TabProps } from './StockPage';

export function MaxDetail({ v, of, editing, onEdit, onDone, t, f }: TabProps & { of: string; editing: boolean; onEdit: (d: MaxDoc) => void; onDone: (act: 'send' | 'cancel' | ReviewAct) => void }) {
  const k = useMaxDoc(v, of, onDone), [cancel, setCancel] = useState(false), can = useCanApprove(v), d = k.r.data, { held, busy, ready } = k.send;
  if (!d) return <Waiting error={k.r.error} title="mx_open_failed" retry={k.r.again} t={t} f={f} />;
  const shop = v.branch ?? d.chi_nhanh, own = ownDraft(d) && !editing, note = sendNote(k.send, (e) => { const x = cashierError(e, [], t, f); return [x.title, x.hint].filter(Boolean).join('. '); }, t), when = (x: string) => dateTime(x, f);
  return (
    <section className="st-pane" aria-label={t('mx_detail')}>
      <div className="ks-filters">
        <div><h2>{d.title || d.doc_no} · {d.status_label}</h2><p>{t('mx_head', { no: d.doc_no, branch: d.chi_nhanh, who: d.created_by_name, at: when(d.created_at) })}{d.approved_at ? ` · ${t('mx_head_ok', { who: d.approved_by_name ?? '', at: when(d.approved_at) })}` : ''}</p></div>
        <span className="ks-gap" />
        <Btn onClick={() => saveFile(sheetFile(d.doc_no, detailSheet(d, shop, t)), 'stock_max_export')}>{t('fund_excel')}</Btn>
        <Btn disabled={k.r.busy} onClick={k.r.again}>{t(k.r.busy ? 'o_refreshing' : 'o_refresh')}</Btn>
        {held ? <Btn tone="primary" disabled={busy} onClick={k.again}>{t('st_again')}</Btn> : !own ? null : (
          <><Btn disabled={busy} onClick={() => onEdit(d)}>{t('mx_edit')}</Btn><Btn tone="primary" disabled={busy || !ready} onClick={() => k.run('send')}>{t('mx_send')}</Btn><Btn tone="danger" disabled={busy || !ready} onClick={() => setCancel(true)}>{t('mx_cancel')}</Btn></>
        )}
      </div>
      <Stale error={k.r.error} t={t} f={f} />
      {note ? <p className="ks-warn" role="alert">{note}</p> : null}
      <p className="st-note">{t('mx_n_lines', { n: d.lines.length })}. {d.status === 'submitted' ? t('mx_waiting') : d.status === 'approved' ? `${t('mx_done')}${d.pending_apply ? ` ${t('mx_done_wait', { n: d.pending_apply })}` : ''}` : d.status === 'draft' ? t(d.mine ? 'mx_draft_mine' : 'mx_draft_other') : t('mx_dropped')}</p>
      {d.note ? <p>{t('mx_note_of', { note: d.note })}</p> : null}
      {d.review_note ? <p>{t('mx_review_of', { note: d.review_note })}</p> : null}
      {reviewable(d, can) ? <MaxReview v={v} d={d} onDone={(act) => { onDone(act); k.r.again(); }} t={t} f={f} /> : (
      <div className="st-table"><table aria-label={t('mx_doc_lines')}>
        <thead><tr>{DETAIL[d.kind].map((c) => <th key={c}>{t(c)}</th>)}</tr></thead>
        <tbody>{d.lines.length === 0 ? <Empty span={DETAIL[d.kind].length}>{t('mx_no_lines')}</Empty> : d.lines.map((l) => <tr key={l.line_key}>{detailCells(d, l, shop, t).map((c, i) => <td key={i} className={typeof c === 'string' ? undefined : 'ks-num'}>{typeof c === 'string' ? c || '-' : showQty(c.n, f)}</td>)}</tr>)}</tbody>
      </table></div>)}
      {cancel ? <Confirm open title={t('mx_cancel_ask', { no: d.doc_no })} consequence={t('mx_cancel_text')} confirmLabel={t('mx_cancel_yes')} onCancel={() => setCancel(false)} onConfirm={() => { setCancel(false); k.run('cancel'); }} /> : null}
    </section>
  );
}
