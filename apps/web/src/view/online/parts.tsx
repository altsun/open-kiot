// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 11:49 PM Johnny Chu - Chu Hoàng Anh] L2-ONLINE-MAN — VIEW mảnh dùng chung của đơn online: nhãn trạng thái, dấu bom, dấu phản hồi, thanh bước, tệp khách gửi, bảng hàng và tiền tạm tính.
import { useState, type ReactNode } from 'react';
import type { ShellT } from '@bizcity/web-shell/i18n-core';
import { Badge, Btn } from '@bizcity/web-shell/ui-kit';
import { onlineStep } from '@open-kiot/retail-kernel';
import type { Priced } from '../../controller/online/useOnline';
import { useLoaded } from '../../controller/useLoaded';
import type { OnlineApi, OnlineOrder } from '../../model/online/api';
import { botTotal, missingSkus } from '../../model/online/form';
import { appointmentText, feedbackText, liveAppointment } from '../../model/online/text';
import { cashierError } from '../../model/sale/errors';
import { showMoney, showQty, sign, type Fmt } from '../../model/sale/money';

export interface OlProps { api: OnlineApi; t: ShellT; f: Fmt }
const TONE = { new: 'warning', confirmed: 'info', shipping: 'info', done: 'success', cancelled: 'danger' } as const;
export const Bom = ({ n, t }: { n: number; t: ShellT }) => (n > 0 ? <span title={t('ol_bom_hint')}><Badge tone="danger">{t('ol_bom_n', { n })}</Badge></span> : null);

export function Status({ o, t }: { o: OnlineOrder; t: ShellT }) {
  const news = feedbackText(o, t);
  return (
    <div className="ol-status" title={o.cancel_reason || undefined}>
      <Badge tone={TONE[o.status]}>{t(`ol_s.${o.status}`)}{o.cancel_kind ? ` · ${t(`ol_k.${o.cancel_kind}`)}` : ''}</Badge>
      {o.sale_no ? <small>{o.sale_no}</small> : null}
      {o.open_requests > 0 ? <small data-warn>{t('ol_n_requests', { n: o.open_requests })}</small> : null}
      {o.open_complaints > 0 ? <small data-bad>{t('ol_n_complaints', { n: o.open_complaints })}</small> : null}
      {news ? <Badge tone="danger">{news}</Badge> : null}
      {liveAppointment(o) ? <small data-warn>{appointmentText(o.appointment_at!, o.appointment_note, t)}</small> : null}
    </div>
  );
}
/** Nút của bước tiếp theo; khoá chữ theo việc và theo khách đến lấy hay giao tận nơi. */
export const stepLabel = (a: 'confirm' | 'ship' | 'complete', o: OnlineOrder, alt: boolean) => (a !== 'complete' ? `ol_do.${a}` : alt ? 'ol_do.pickup_alt' : o.status === 'confirmed' ? 'ol_do.pickup' : 'ol_do.complete');
const STEPS = ['new', 'confirmed', 'shipping', 'done'] as const;
export function StepBar({ o, t }: { o: OnlineOrder; t: ShellT }) {
  const s = onlineStep(o);
  if (s.index < 0) return <p className="ks-err">{t('ol_h.cancelled')}</p>;
  return (
    <div className="ol-steps">
      <ol>{STEPS.map((k, i) => <li key={k} aria-current={i === s.index ? 'step' : undefined} data-past={i < s.index || undefined}>{t(`ol_s.${k}`)}</li>)}</ol>
      {s.primary ? <p data-testid="ol-hint"><b>{t('ol_todo')}</b> {t(`ol_h.${o.status === 'confirmed' && s.primary === 'complete' ? 'pickup' : o.status}`)}</p> : null}
    </div>
  );
}
export const Box = ({ title, tone, children }: { title: string; tone?: 'warn' | 'bad'; children: ReactNode }) => <section className="ol-box" data-tone={tone}><h3>{title}</h3>{children}</section>;

/** Tệp nặng nên chỉ tải khi bấm xem. */
export function FileLink({ api, orderId, fileId, label, t, f }: OlProps & { orderId: string; fileId: string; label: string }) {
  const [show, setShow] = useState(false), { got } = useLoaded(show ? `${orderId}/${fileId}` : null, () => api.file(orderId, fileId));
  if (!show) return <Btn size="sm" onClick={() => setShow(true)}>{label}</Btn>;
  if (!got) return <small>{t('ol_loading_file')}</small>;
  if ('error' in got) return <small className="ks-err" role="alert">{cashierError(got.error, [], t, f).title}</small>;
  const src = `data:${got.data.content_type};base64,${got.data.data}`;
  return got.data.content_type.startsWith('image/') ? <img className="ol-img" src={src} alt={got.data.name} /> : <a href={src} download={got.data.name}>{got.data.name}</a>;
}

/** Ô tiền tạm tính ở danh sách: đúng số ở chi tiết. */
export function EstimateCell({ p, t, f }: { p: Priced; t: ShellT; f: Fmt }) {
  if (!p) return <>…</>;
  if ('none' in p) return <span title={t('ol_none_known')}>—</span>;
  if ('failed' in p) return <span title={cashierError(p.failed, [], t, f).title}>—</span>;
  return <>{showMoney(p.got.sum, f)}</>;
}
export function Items({ o, p, t, f }: { o: OnlineOrder; p: Priced; t: ShellT; f: Fmt }) {
  const e = p && 'got' in p ? p.got : null, missing = missingSkus(o), lost = p && 'failed' in p ? cashierError(p.failed, [], t, f).title : null;
  const row = (label: string, v: string, id?: string) => <p className="ol-money" key={label}><span>{label}</span><b data-testid={id}>{v}</b></p>;
  return (
    <Box title={t('ol_items', { n: o.lines.length })}>
      <table className="bz-table"><tbody>
        {(e?.lines ?? o.lines.map((l, i) => ({ key: String(i), name: l.name || l.sku, qty: l.qty, unit: l.unit, amount: null, gift: false }))).map((l) => <tr key={l.key}><td>{l.gift ? `${t('ol_gift')} ` : ''}{l.name}</td><td data-num>{showQty(l.qty, f)} {l.unit}</td><td data-num>{l.amount === null ? '…' : showMoney(l.amount, f)}</td></tr>)}
      </tbody></table>
      {missing.length ? <p className="ks-err" role="alert">{t('ol_missing', { skus: missing.join(', ') })}</p> : null}
      {lost ? <p className="ks-err" role="alert">{t('ol_no_price', { why: lost })}</p> : null}
      {e ? <>{row(t('ol_goods'), showMoney(e.gross, f))}{sign(e.discount) > 0 ? row(t('ol_promo'), `−${showMoney(e.discount, f)}`) : null}{sign(e.ship) > 0 ? row(t('ol_ship'), showMoney(e.ship, f)) : null}{row(t('ol_estimate'), showMoney(e.sum, f), 'ol-sum')}</> : null}
      <p className="ol-money" data-differs={e?.differs || undefined}><span>{t(e?.differs ? 'ol_bot_differs' : 'ol_bot_said')}</span><b>{showMoney(botTotal(o), f)}</b></p>
    </Box>
  );
}
