// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-31 10:31 PM Johnny Chu - Chu Hoàng Anh] P-OFF-DUYET-MAN — VIEW chi tiết một đơn bán lúc mất mạng rồi Duyệt kèm ghi chú. Không có nút từ chối: khách đã cầm hàng, cần chỉnh thì lập phiếu trả sau khi duyệt (NT-BH-077 S2).
import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { ShellT } from '@bizcity/web-shell/i18n-core';
import { dateTime } from '@bizcity/web-shell/format';
import { Btn, Sheet } from '@bizcity/web-shell/ui-kit';
import { useApprove } from '../../controller/offline-review/useReview';
import { approveProblem, blockedBy, gapOf, reasonDetail, reasonName, reasonText, type OfflineSale, type ReviewApi } from '../../model/offline-review/api';
import { useLoaded } from '../../controller/useLoaded';
import type { OrderDetail } from '../../model/orders/api';
import { OrderLines, OrderPromos } from '../orders/OrderLines';
import { abs, showMoney, sign, type Fmt } from '../../model/sale/money';

interface Props { api: ReviewApi; x: OfflineSale; allowed: boolean; onDone: (got: OfflineSale) => void; /** `changed`: có thể đơn đã đổi ở máy chủ, đọc lại danh sách. */ onClose: (changed: boolean) => void; t: ShellT; f: Fmt }

export function ReviewSheet({ api, x, allowed, onDone, onClose, t, f }: Props) {
  const s = useApprove(api, x, onDone), [note, setNote] = useState(''), stop = blockedBy(x, allowed), p = s.error ? approveProblem(s.error, t, f) : null, close = () => onClose(s.error !== null);
  const sale = useLoaded<OrderDetail>(x.sale_id, () => api.sale(x.sale_id)).got, d = sale && 'data' in sale ? sale.data : null;
  // hộp của lõi đặt con trỏ vào ô ghi chú ở cuối: kéo về đầu để người duyệt đọc số tiền và lý do trước
  const top = useRef<HTMLFormElement>(null);
  useEffect(() => { const body = top.current?.closest('.bz-body'); if (body) body.scrollTop = 0; }, []);
  const row = (label: string, value: ReactNode, id?: string) => <div key={label}><dt>{label}</dt><dd data-testid={id}>{value}</dd></div>;
  const gap = gapOf(x), money = (v: string) => showMoney(v, f);
  return (
    <Sheet open title={t('om_detail', { no: x.sale_no })} onClose={close} busy={s.busy} error={p?.text}
      footer={<><Btn disabled={s.busy} onClick={close}>{t(x.review_status === 'pending' && !stop ? 'om_later' : 'om_close')}</Btn>
        {x.review_status === 'pending' ? <Btn type="submit" form="om-approve" tone="primary" busy={s.busy} disabled={stop !== null || Boolean(p && !p.retry)}>{t(p?.retry ? 'om_again' : 'om_approve')}</Btn> : null}</>}>
      <form id="om-approve" ref={top} className="om-sheet" onSubmit={(e) => { e.preventDefault(); if (x.can_approve) void s.submit(note); }}>
        <dl className="om-facts">
          {row(t('om_c.no'), x.sale_no)}
          {x.printed_no ? row(t('om_printed_label'), x.printed_no) : null}
          {row(t('om_c.counter'), `${x.quay} · ${x.branch || t('om_no_branch')}`)}
          {row(t('om_made_at'), dateTime(x.created_at, f))}
          {row(t('om_received_at'), dateTime(x.received_at, f))}
          {row(t('om_c.seller'), <>{x.cashier_name}{x.seller_unverified ? <small className="om-soft">{t('om_unverified_long')}</small> : null}</>)}
          {row(t('om_sender'), x.sent_by_name)}
          {d?.partner_name ? row(t('om_customer'), [d.partner_name, d.partner_phone].filter(Boolean).join(' · ')) : null}
        </dl>
        <dl className="om-money">
          {row(t('om_c.paid'), money(x.total), 'om-paid')}
          {row(t('om_c.server'), x.recomputed_total === null ? t('om_no_server') : money(x.recomputed_total), 'om-server')}
          {row(t('om_c.gap'), gap === null ? '—' : sign(gap) === 0 ? t('om_gap_none') : t(sign(gap) > 0 ? 'om_gap_over' : 'om_gap_short', { amount: money(abs(gap)) }), 'om-gap')}
        </dl>
        {x.reasons.length ? (
          <section><h4>{t('om_why_title')}</h4>
            <ul className="om-reasons" data-testid="om-reasons">{x.reasons.map((r) => <li key={r.reason} data-reason={r.reason}><b>{reasonName(r, t)}</b><span>{reasonText(r, t)}</span>
              {r.items?.length ? <small>{t('om_items', { list: r.items.join(', ') })}</small> : null}{reasonDetail(r) ? <small>{t('om_server_says', { text: reasonDetail(r) })}</small> : null}</li>)}</ul>
          </section>
        ) : <p>{t('om_no_reason')}</p>}
        <section><h4>{t('om_goods')}</h4>{d ? <><OrderLines d={d} t={t} f={f} /><OrderPromos d={d} t={t} f={f} /></> : <p>{t(sale ? 'om_goods_failed' : 'om_goods_loading')}</p>}</section>
        {x.review_status === 'approved' ? <p className="om-ok">{t('om_decided', { who: x.decided_by_name, at: x.decided_at ? dateTime(x.decided_at, f) : '' })}{x.note ? ` ${t('om_noted', { note: x.note })}` : ''}</p> : null}
        {stop ? <p className="om-stop" role="note" data-testid="om-stop">{t(stop === 'own' ? 'om_stop_own' : 'om_stop_right')}</p> : null}
        {x.can_approve ? (
          <>
            <div className="om-note"><p>{t('om_effect')}</p><p>{t('om_no_reject')}</p></div>
            <label className="bz-field">{t('om_note')}<input value={note} maxLength={500} disabled={s.busy} autoComplete="off" onChange={(e) => setNote(e.target.value)} /></label>
          </>
        ) : null}
      </form>
    </Sheet>
  );
}
