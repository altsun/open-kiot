// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 11:49 PM Johnny Chu - Chu Hoàng Anh] L2-ONLINE-MAN — VIEW chi tiết một đơn online: việc phải làm lên đầu, khách, hàng và tiền, báo chuyển khoản, hội thoại, nhật ký. Mở ra là đánh dấu đã xem phản hồi.
import { useState } from 'react';
import { Btn, Sheet, State } from '@bizcity/web-shell/ui-kit';
import { onlineEditable, onlineOpen, onlineStep } from '@open-kiot/retail-kernel';
import { useOnlineDetail, useOnlineWrite, type Priced } from '../../controller/online/useOnline';
import type { OnlineDetail, OnlineOrder } from '../../model/online/api';
import { appointmentText, eventText, shortTime, sourceText } from '../../model/online/text';
import type { SaleApi } from '../../model/sale/api';
import { cashierError } from '../../model/sale/errors';
import { showMoney } from '../../model/sale/money';
import { topOnly } from '../top-only';
import { CancelSheet, ComplaintRow, NoticeBox, RequestRow, RescheduleSheet } from './Actions';
import { FormSheet } from './FormSheet';
import { Bom, Box, FileLink, Items, Status, StepBar, stepLabel, type OlProps } from './parts';

interface P extends OlProps { sale: SaleApi; quay: string; id: string; price: (o: OnlineOrder) => Priced; onClose: () => void; onChanged: () => void; onComplete: (o: OnlineOrder) => void }
export function Detail({ api, sale, quay, id, price, onClose, onChanged, onComplete, t, f }: P) {
  const d = useOnlineDetail(api, id, onChanged), [open, setOpen] = useState<'edit' | 'cancel' | 'resched' | null>(null);
  const w = useOnlineWrite(api, () => { d.again(); onChanged(); }), o = d.data, e = w.error ?? d.error, x = e ? cashierError(e, [], t, f) : null;
  const steps = o ? onlineStep(o) : null, close = () => { setOpen(null); w.clear(); };
  // Hoàn tất, Thu tiền do màn bán làm: hoá đơn gửi online_id, máy chủ hoàn tất đơn online cùng giao dịch (L2-ONLINE-BAN)
  const go = o && steps ? [steps.alt, steps.primary].flatMap((a) => (a ? [a] : [])) : [];
  return (
    <>
      <Sheet open title={t('ol_title_one', { code: o?.code ?? '' })} onClose={topOnly(onClose)} error={open || !x ? null : [x.title, x.hint].filter(Boolean).join('. ')}
        footer={<div className="ol-foot">
          {o && onlineEditable(o.status) ? <><Btn onClick={() => setOpen('edit')}>{t('ol_edit')}</Btn><Btn onClick={() => setOpen('resched')}>{t('ol_resched')}</Btn></> : null}
          {o && onlineOpen(o.status) ? <Btn tone="danger" onClick={() => setOpen('cancel')}>{t(o.status === 'shipping' ? 'ol_not_taken' : 'ol_cancel')}</Btn> : null}
          <Btn onClick={onClose}>{t('o_close')}</Btn>
          {o ? go.map((a) => <Btn key={a} tone="primary" disabled={w.busy} onClick={() => (a === 'complete' ? onComplete(o) : void w.run('move', { id, to: a === 'ship' ? 'shipping' : 'confirmed' }))}>{t(stepLabel(a, o, a === steps?.alt))}</Btn>) : null}
        </div>}>
        {!o ? (x ? <State kind="error" error={{ message: x.title, hint: x.hint, code: x.code }} action={<Btn tone="primary" onClick={d.again}>{t('retry')}</Btn>} /> : <State kind="loading" />)
          : <div className="ol-detail" data-testid="ol-detail"><small>{sourceText(o, t)}{o.external_ref ? ` · ${t('ol_ref', { ref: o.external_ref })}` : ''} · {shortTime(o.created_at)}</small><Status o={o} t={t} /><StepBar o={o} t={t} /><Body api={api} o={o} p={price(o)} w={w} t={t} f={f} /></div>}
      </Sheet>
      {o && open === 'edit' ? <FormSheet api={api} sale={sale} quay={quay} order={o} onDone={() => { close(); d.again(); onChanged(); }} onClose={close} t={t} f={f} /> : null}
      {o && open === 'cancel' ? <CancelSheet api={api} o={o} w={w} onClose={close} t={t} f={f} /> : null}
      {o && open === 'resched' ? <RescheduleSheet api={api} o={o} w={w} onClose={close} t={t} f={f} /> : null}
    </>
  );
}

function Body({ api, o, p, w, t, f }: OlProps & { o: OnlineDetail; p: Priced; w: ReturnType<typeof useOnlineWrite> }) {
  const pay = o.payment_notice, asks = o.requests.filter((r) => r.status === 'open'), live = o.complaints.filter((c) => c.status !== 'resolved'), done = o.complaints.filter((c) => c.status === 'resolved');
  const complaint = (c: OnlineDetail['complaints'][number]) => <ComplaintRow key={c.id} api={api} o={o} c={c} w={w} t={t} f={f} />;
  return (
    <>
      {o.cancel_reason ? <p className="ks-err">{t('ol_cancelled_for', { reason: o.cancel_reason })}</p> : null}
      {asks.length ? <Box title={t('ol_requests')} tone="warn">{asks.map((r) => <RequestRow key={r.id} o={o} r={r} w={w} t={t} />)}</Box> : null}
      {live.length ? <Box title={t('ol_complaints')} tone="bad">{live.map(complaint)}</Box> : null}
      <div className="ol-two">
        <div>
          <Box title={t('ol_customer')}>
            <span data-testid="ol-customer"><b>{o.customer_name || t('ol_someone')}</b> <Bom n={o.bom_count} t={t} /></span><span>{o.phone}</span><span>{t('ol_to')}: {o.address || t('ol_pickup')}</span>
            {o.appointment_at ? <span>{appointmentText(o.appointment_at, o.appointment_note, t)}</span> : null}{o.note ? <span className="ol-pre">{o.note}</span> : null}
          </Box>
          <Items o={o} p={p} t={t} f={f} />
          {pay ? <Box title={t('ol_paid')} tone="warn"><span data-testid="ol-paid"><b>{showMoney(pay.amount, f)}</b>{pay.reference ? ` · ${t('ol_paid_ref', { ref: pay.reference })}` : ''}{pay.note ? ` · ${pay.note}` : ''}</span><small>{t('ol_paid_hint')}</small>{pay.file_id ? <FileLink api={api} orderId={o.id} fileId={pay.file_id} label={t('ol_paid_image')} t={t} f={f} /> : null}</Box> : null}
        </div>
        <div>
          <Box title={t('ol_talk', { n: o.messages.length })}>
            {o.messages.length ? <div className="ol-talk">{o.messages.map((m) => <div key={m.id} data-sender={m.sender}><small>{t(`ol_who.${m.sender}`)} · {shortTime(m.at)}</small>{m.text ? <p className="ol-pre">{m.text}</p> : null}{m.file ? <FileLink api={api} orderId={o.id} fileId={m.file.id} label={t('ol_view_file', { name: m.file.name })} t={t} f={f} /> : null}</div>)}</div> : <small>{t('ol_talk_none')}</small>}
          </Box>
          {onlineOpen(o.status) ? <NoticeBox o={o} w={w} t={t} /> : null}
          {done.length ? <Box title={t('ol_complaints_done')}>{done.map(complaint)}</Box> : null}
          <details className="ol-box"><summary>{t('ol_log', { n: o.events.length })}</summary><ul>{o.events.map((e) => <li key={e.id}>{shortTime(e.at)} · {eventText(e, t)}</li>)}</ul></details>
        </div>
      </div>
    </>
  );
}
