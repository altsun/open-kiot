// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 03:19 PM Johnny Chu - Chu Hoàng Anh] L1-CHUYEN-KHO — VIEW một lần chuyển: đề nghị (duyệt, từ chối) và phiếu chuyển kho (nhận theo số thực nhận, từ chối, duyệt xuất, huỷ, ghi chú). ADAPT open-pos@104b3075:react/src/features/khoChuyen/{RequestDetail,TransferDetail}.tsx.
import { useState } from 'react';
import type { ShellT } from '@bizcity/web-shell/i18n-core';
import { date } from '@bizcity/web-shell/format';
import { Btn, Sheet, State } from '@bizcity/web-shell/ui-kit';
import type { StockTransfers } from '../../controller/stock/useStockTransfers';
import { cashierError } from '../../model/sale/errors';
import { showQty, type Fmt } from '../../model/sale/money';
import { placeOf } from '../../model/stock/flow';
import type { RequestLine, StockRequest } from '../../model/stock/transfer-api';
import { saveFile } from '../save-file';
import { sheet } from '../sheet';
import { AskSheet, type Ask } from './AskSheet';
import { TicketPart } from './TicketPart';

interface Props { v: StockTransfers; /** Mở form sửa đề nghị; null = không có quyền lập. */ onEdit: ((of: string) => void) | null; onClose: () => void; t: ShellT; f: Fmt }
export const Facts = ({ rows }: { rows: [string, string][] }) => <dl className="ks-facts">{rows.map(([k, x]) => <div key={k}><dt>{k}</dt><dd>{x || '—'}</dd></div>)}</dl>;

export function TransferDetail({ v, onEdit, onClose, t, f }: Props) {
  const { got } = v.detail, d = got && 'data' in got ? got.data : null, e = got && 'error' in got ? cashierError(got.error, [], t, f) : null;
  const [ask, setAsk] = useState<Ask | null>(null);
  return (
    <Sheet open title={t('ck_detail', { no: [d?.request?.request_no, d?.ticket?.transfer_no].filter(Boolean).join(' → ') })} onClose={onClose} footer={<Btn onClick={onClose}>{t('o_close')}</Btn>}>
      {e ? <State kind="error" error={{ message: t('ck_detail_failed'), hint: e.title, code: e.code }} action={<Btn tone="primary" onClick={v.refresh}>{t('retry')}</Btn>} /> : null}
      {!got ? <State kind="loading" title={t('ck_loading')} /> : null}
      {d?.request ? <RequestPart v={v} r={d.request} onEdit={onEdit} onAsk={setAsk} t={t} f={f} /> : null}
      {d?.ticket ? <TicketPart key={d.ticket.version} v={v} p={d.ticket} onAsk={setAsk} t={t} f={f} /> : null}
      {d?.request && d.request.status !== 'pending' && !d.ticket ? <p className="ks-none">{t('ck_no_ticket')}</p> : null}
      {ask ? <AskSheet key={ask.slot} ask={ask} scope={v.scope} onDone={() => { setAsk(null); v.refresh(); }} onClose={() => setAsk(null)} t={t} f={f} /> : null}
    </Sheet>
  );
}

function RequestPart({ v, r, onEdit, onAsk, t, f }: Omit<Props, 'onClose'> & { r: StockRequest; onAsk: (a: Ask) => void }) {
  const decide = v.flows.some((x) => x.requestRef === r.request_ref && x.request?.can_decide) && r.status === 'pending';
  const can = v.flows.some((x) => x.requestRef === r.request_ref && x.editable), exp = (l: RequestLine) => (l.lot_no ? (l.exp_date ? date(l.exp_date, f) : t('dn_lot_no_exp')) : '');
  const line = `${r.request_no}: ${r.from_branch} → ${placeOf(r.to_branch, r.to_kho)}`;
  const head = ['ck_sku', 'item', 'unit', 'ck_qty', 'ck_line_note', 'dn_lot_no', 'dn_exp'].map((k) => t(k));
  return (
    <section className="ks-card ks-wide" aria-label={t('ck_request_title')}>
      <h2>{t('ck_request_title')}</h2>
      <Facts rows={[[t('ck_request'), r.request_no], [t('ck_made'), date(r.doc_date, f)], [t('ck_from'), r.from_branch], [t('ck_to'), placeOf(r.to_branch, r.to_kho)], [t('ct_staff'), r.created_by_name], [t('customer_label'), [r.partner_name, r.partner_code].filter(Boolean).join(' · ')],
        [t('ct_status'), r.status_label], [t('ck_reason'), r.reason_label], [t('ck_note'), r.note], ...(r.close_reason ? [[t('ck_close_reason'), r.close_reason]] as [string, string][] : [])]} />
      <div className="ks-lines"><table>
        <thead><tr>{head.map((h, i) => <th key={h} className={i === 3 ? 'ks-num' : undefined}>{h}</th>)}</tr></thead>
        <tbody>{r.lines.map((l) => <tr key={l.line_key}><td>{l.sku}</td><td>{l.name}</td><td>{l.unit}</td><td className="ks-num">{showQty(l.qty_base, f)}</td><td>{l.note}</td><td>{l.lot_no || t('dn_lot_auto')}</td><td>{exp(l)}</td></tr>)}</tbody>
      </table></div>
      <div className="ks-filters">
        <Btn onClick={() => saveFile(sheet(r.request_no, line, head, r.lines.map((l) => [l.sku, l.name, l.unit, showQty(l.qty_base, f), l.note, l.lot_no ?? '', exp(l)])))}>{t('fund_excel')}</Btn>
        {onEdit && r.status === 'pending' ? <Btn disabled={!can} title={can ? undefined : t('dn_edit_not')} onClick={() => onEdit(r.request_ref)}>{t('dn_edit')}</Btn> : null}
        {decide ? <>
          <Btn onClick={() => onAsk({ slot: `kho:de-nghi-tu-choi:${r.request_ref}:${r.version}`, title: t('ck_req_reject'), text: line, yes: t('ck_req_reject_yes'), reason: t('ck_req_reject_reason'), min: 5, danger: true, run: (key, reason) => v.api.rejectRequest(r.request_ref, reason, key) })}>{t('ck_req_reject')}</Btn>
          <Btn tone="primary" onClick={() => onAsk({ slot: `kho:de-nghi-duyet:${r.request_ref}:${r.version}`, title: t('ck_req_approve'), text: `${line}. ${t('ck_req_approve_text')}`, yes: t('ck_req_approve'), run: (key) => v.api.approve(r.request_ref, key) })}>{t('ck_req_approve')}</Btn>
        </> : null}
      </div>
    </section>
  );
}
