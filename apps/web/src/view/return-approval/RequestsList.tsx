// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 12:26 AM Johnny Chu - Chu Hoàng Anh] L2-TRA-DUYET-MAN — VIEW danh sách yêu cầu trả hàng: lọc trạng thái, duyệt hoặc từ chối. Người gửi không thấy nút duyệt yêu cầu của mình.
import { useMemo, useState } from 'react';
import { Badge, Btn, State } from '@bizcity/web-shell/ui-kit';
import { DataGrid, type Column } from '@bizcity/web-shell/data-grid';
import { date, dateTime } from '@bizcity/web-shell/format';
import type { ShellT } from '@bizcity/web-shell/i18n-core';
import type { Returns } from '../../controller/returns/useReturns';
import { useLoaded } from '../../controller/useLoaded';
import { approvalApi, type RequestStatus, type ReturnRequest } from '../../model/return-approval/api';
import { cashierError } from '../../model/sale/errors';
import { showMoney, showQty, type Fmt } from '../../model/sale/money';
import { returnHash } from '../../model/route';
import { AskSheet } from '../stock/AskSheet';

const TONE = { pending: 'warning', approved: 'success', rejected: 'danger', used: undefined } as const;
const goodsOf = (r: ReturnRequest, t: ShellT, f: Fmt) => r.lines.map((l) => `${showQty(l.qty, f)} ${l.unit} ${l.name}${l.condition === 'bad' ? ` (${t('ra_bad')})` : ''}`).join(', ');

export function RequestsList({ r, t, f }: { r: Returns; t: ShellT; f: Fmt }) {
  const api = useMemo(() => approvalApi(r.call), [r.call]), [status, setStatus] = useState<RequestStatus | ''>(''), [turn, setTurn] = useState(0), [ask, setAsk] = useState<{ x: ReturnRequest; approve: boolean } | null>(null);
  const { got, busy } = useLoaded<ReturnRequest[]>(JSON.stringify([r.range, status, turn, r.turn]), () => api.list(r.range.from, r.range.to, status));
  const canDecide = Boolean(r.who?.permissions?.includes('kiot:tra-hang-duyet')), me = r.who ? `user:${r.who.userId}` : null;
  const reload = () => { setAsk(null); setTurn((n) => n + 1); };
  const columns: Column<ReturnRequest>[] = [
    { key: 'requested_at', header: t('return_date'), width: 135, value: (x) => dateTime(x.requested_at, f) },
    { key: 'sale_no', header: t('return_sale'), width: 170, render: (x) => <a href={returnHash(x.sale_no)}>{x.sale_no}</a> },
    { key: 'kind', header: t('ra_kind'), width: 120, value: (x) => [x.late ? t('ra_late') : '', x.cross_shop ? t('ra_cross') : ''].filter(Boolean).join(', ') },
    { key: 'branch', header: t('ra_branch'), width: 90, value: (x) => x.branch || t('ra_common') },
    { key: 'goods', header: t('ra_goods'), width: 240, value: (x) => goodsOf(x, t, f) },
    { key: 'refund_total', header: t('return_money'), type: 'money', width: 105, value: (x) => Number(x.refund_total), render: (x) => showMoney(x.refund_total, f) },
    { key: 'reason', header: t('return_reason'), width: 180 },
    { key: 'requested_by_name', header: t('ra_sent'), width: 120 },
    { key: 'status', header: t('ra_status'), width: 110, value: (x) => t(`ra_st.${x.status}`), render: (x) => <Badge tone={TONE[x.status]}>{t(`ra_st.${x.status}`)}</Badge> },
    { key: 'result', header: t('ra_result'), width: 200, value: (x) => [x.decided_by_name, x.decision_note, x.return_no].filter(Boolean).join(' · ') },
    ...(canDecide ? [{ key: 'do', header: '', title: t('ra_result'), width: 160, noFilter: true, noSort: true, noExport: true, render: (x: ReturnRequest) => (x.status !== 'pending' ? null : x.requested_by === me ? <small>{t('ra_own')}</small>
      : <><Btn size="sm" tone="primary" onClick={() => setAsk({ x, approve: true })}>{t('ra_approve')}</Btn>{' '}<Btn size="sm" onClick={() => setAsk({ x, approve: false })}>{t('ra_reject')}</Btn></>) }] : []),
  ];
  const e = got && 'error' in got ? cashierError(got.error, [], t, f) : null;
  return (
    <>
      <div className="ks-filters"><label className="bz-field">{t('ra_status')}<select value={status} onChange={(x) => setStatus(x.target.value as RequestStatus | '')}><option value="">{t('ra_all')}</option>{(['pending', 'approved', 'rejected', 'used'] as const).map((s) => <option key={s} value={s}>{t(`ra_st.${s}`)}</option>)}</select></label></div>
      {e ? <State kind="error" error={{ message: t('ra_failed'), hint: e.title, code: e.code }} action={<Btn tone="primary" onClick={reload}>{t('retry')}</Btn>} /> : !got || busy ? <State kind="loading" title={t('ra_loading')} />
        : 'data' in got && got.data.length === 0 ? <State kind="empty" title={t('ra_none')} /> : 'data' in got ? <DataGrid rows={got.data} columns={columns} rowKey={(x) => x.request_id} storageKey="kiot.yeu-cau-tra" format={f} /> : null}
      {ask ? <AskSheet scope={r.scope} ask={{ slot: `duyet-tra:${ask.x.request_id}:${ask.approve}`, title: t(ask.approve ? 'ra_approve' : 'ra_reject'), yes: t(ask.approve ? 'ra_approve' : 'ra_reject'), reason: t(ask.approve ? 'ra_note' : 'ra_reject_reason'), ...(ask.approve ? {} : { min: 3, danger: true }),
        text: t(ask.approve ? 'ra_ask_approve' : 'ra_ask_reject', { goods: goodsOf(ask.x, t, f), no: ask.x.sale_no, date: date(ask.x.sale_date, f), amount: showMoney(ask.x.refund_total, f) }), run: (key, note) => api.decide(ask.x.request_id, ask.approve, note, key) }} onDone={reload} onClose={() => setAsk(null)} t={t} f={f} /> : null}
    </>
  );
}
