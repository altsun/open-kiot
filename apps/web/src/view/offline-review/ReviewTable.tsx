// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-31 10:31 PM Johnny Chu - Chu Hoàng Anh] P-OFF-DUYET-MAN — VIEW bảng đơn bán lúc mất mạng: số đơn và số trên phiếu khách cầm, quầy, giờ lập và giờ nhận, người bán và người gửi, tiền đã thu so với máy chủ tính lại, lý do.
import type { ReactNode } from 'react';
import type { ShellT } from '@bizcity/web-shell/i18n-core';
import { dateTime } from '@bizcity/web-shell/format';
import { Badge, Btn } from '@bizcity/web-shell/ui-kit';
import { blockedBy, gapOf, gapText, reasonName, type OfflineSale } from '../../model/offline-review/api';
import { showMoney, sign, type Fmt } from '../../model/sale/money';

const COLS = ['no', 'counter', 'time', 'seller', 'paid', 'server', 'gap', 'why', 'state'] as const, NUM: readonly string[] = ['paid', 'server', 'gap'];

export function ReviewTable({ rows, allowed, onOpen, t, f }: { rows: readonly OfflineSale[]; allowed: boolean; onOpen: (x: OfflineSale) => void; t: ShellT; f: Fmt }) {
  return (
    <div className="om-wrap"><table className="om-table" data-testid="om-table">
      <thead><tr>{COLS.map((k) => <th key={k} data-num={NUM.includes(k) || undefined}>{t(`om_c.${k}`)}</th>)}<th><span className="om-hide">{t('om_open')}</span></th></tr></thead>
      <tbody>{rows.map((x) => <Row key={x.sale_id} x={x} allowed={allowed} onOpen={() => onOpen(x)} t={t} f={f} />)}</tbody>
    </table></div>
  );
}

function Row({ x, allowed, onOpen, t, f }: { x: OfflineSale; allowed: boolean; onOpen: () => void; t: ShellT; f: Fmt }) {
  const gap = gapOf(x), own = blockedBy(x, allowed) === 'own';
  const cell: Record<(typeof COLS)[number], ReactNode> = {
    no: <><b>{x.sale_no}</b>{x.printed_no ? <small>{t(x.printed_no === x.sale_no ? 'om_same_no' : 'om_printed', { no: x.printed_no })}</small> : null}</>,
    counter: <>{x.quay}<small>{x.branch || t('om_no_branch')}</small></>,
    time: <>{dateTime(x.created_at, f)}<small>{t('om_received', { at: dateTime(x.received_at, f) })}</small></>,
    seller: <>{x.cashier_name}{x.sent_by_name && x.sent_by_name !== x.cashier_name ? <small>{t('om_sent_by', { who: x.sent_by_name })}</small> : null}{x.seller_unverified ? <small className="om-soft">{t('om_unverified')}</small> : null}</>,
    paid: <b>{showMoney(x.total, f)}</b>,
    server: x.recomputed_total === null ? <small className="om-soft">{t('om_no_server')}</small> : showMoney(x.recomputed_total, f),
    gap: <span data-gap={gap === null ? undefined : sign(gap)}>{gapText(gap, (v) => showMoney(v, f))}</span>,
    why: x.reasons.length ? <ul className="om-why">{x.reasons.map((r) => <li key={r.reason}>{reasonName(r, t)}</li>)}</ul> : <small>{t('om_no_reason')}</small>,
    state: x.review_status === 'pending' ? <><Badge tone="warning">{t('om_st.pending')}</Badge>{own ? <small>{t('om_own_short')}</small> : null}</>
      : x.review_status === 'approved' ? <><Badge tone="success">{t('om_st.approved')}</Badge><small>{x.decided_by_name}{x.decided_at ? ` · ${dateTime(x.decided_at, f)}` : ''}</small>{x.note ? <small>{t('om_noted', { note: x.note })}</small> : null}</> : <Badge>{t('om_st.none')}</Badge>,
  };
  return (
    <tr data-sale-no={x.sale_no} data-status={x.review_status || 'none'}>
      {COLS.map((k) => <td key={k} data-label={t(`om_c.${k}`)} data-num={NUM.includes(k) || undefined}><div>{cell[k]}</div></td>)}
      <td className="om-act"><Btn size="sm" tone={x.can_approve ? 'primary' : 'default'} aria-label={t(x.can_approve ? 'om_review_of' : 'om_open_of', { no: x.sale_no })} onClick={onOpen}>{t(x.can_approve ? 'om_review' : 'om_open')}</Btn></td>
    </tr>
  );
}
