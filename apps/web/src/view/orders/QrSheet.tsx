// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 12:33 PM Johnny Chu - Chu Hoàng Anh] L1-QR — VIEW hộp chờ chuyển khoản, dùng ở màn bán và màn Đơn hàng. ADAPT open-pos@104b3075:react/src/features/checkout/QrDialog.tsx.
// [2026-12-27 10:14 PM Johnny Chu - Chu Hoàng Anh] L2-QR-GD — vẽ mã VietQR theo tài khoản đã duyệt của cửa hàng. Tiền về do cổng ngân hàng báo hoặc thu ngân xác nhận; chưa có tài khoản được duyệt thì nêu lý do, vẫn xác nhận tay được.
import { useState } from 'react';
import type { ShellT } from '@bizcity/web-shell/i18n-core';
import { Btn, Confirm, Sheet } from '@bizcity/web-shell/ui-kit';
import { topOnly } from '../top-only';
import { ClockWarning } from '../ClockWarning';
import { useQr, type QrEvents } from '../../controller/orders/useQr';
import type { OrdersApi } from '../../model/orders/api';
import type { Receipt } from '../../model/sale/api';
import { cashierError } from '../../model/sale/errors';
import { minus, showMoney, sign, type Fmt } from '../../model/sale/money';
import { mmss } from '../../model/sale/qr';
import { QrImage } from './QrImage';

interface Props extends QrEvents { api: OrdersApi; order: Receipt; canCancel: boolean; onClose: () => void; t: ShellT; f: Fmt }

export function QrSheet({ api, order: first, canCancel, onClose, t, f, ...on }: Props) {
  const q = useQr(api, first, on);
  const [note, setNote] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  const { order } = q;
  const amount = order.qr!.amount;
  const part = sign(minus(order.totals.total, amount)) > 0;
  const code = q.code && 'data' in q.code ? q.code.data : null;
  const e = q.error ? cashierError(q.error, [], t, f) : null;
  return (
    <div onClickCapture={(ev) => { if ((ev.target as HTMLElement).classList.contains('bz-overlay')) ev.stopPropagation(); }}>{/* bấm nhầm ra ngoài không đóng hộp đang chờ tiền (QrDialog.tsx của OpenPOS) */}
      <Sheet open title={t('qr_title', { no: order.sale_no })} onClose={topOnly(onClose)} error={e ? [e.title, e.hint].filter(Boolean).join('. ') : null}
        footer={(
          <>
            <Btn tone="danger" disabled={!canCancel || q.busy !== null} title={canCancel ? undefined : t('qr_cancel_denied')} onClick={() => setAsking(true)}>{t('qr_cancel')}</Btn>
            <Btn onClick={onClose}>{t('o_close')}</Btn>
            <Btn disabled={q.busy !== null} onClick={() => void q.renew()}>{t('qr_renew')}</Btn>
            <Btn tone="primary" disabled={q.busy !== null || note !== null} onClick={() => setNote('')}>{t('qr_paid')}</Btn>
          </>
        )}>
        <div className="ks-form ks-result" data-testid="qr">
          <small>{part ? t('qr_part', { amount: showMoney(amount, f), total: showMoney(order.totals.total, f) }) : null} {t('qr_hint')}</small>
          {code ? <QrImage code={code} t={t} /> : null}
          <p data-big><span>{t('qr_amount')}</span><b data-testid="qr-amount">{showMoney(amount, f)}</b></p>
          <p><span>{t('qr_content')}</span><b data-testid="qr-content">{code?.content ?? order.sale_no}</b></p>
          <p className="ks-qr-status" data-testid="qr-status" data-over={q.left === 0 || undefined}>{q.left > 0 ? t('qr_waiting', { time: mmss(q.left) }) : t('qr_expired')}</p>
          <ClockWarning t={t} />
          {q.mismatch ? <p className="ks-err" role="alert" data-testid="qr-mismatch">{q.mismatch}</p> : null}
          {q.code === null ? null : <small>{'error' in q.code ? t('qr_code_off', { why: cashierError(q.code.error, [], t, f).title }) : t(q.code.data.auto_check ? 'qr_auto' : 'qr_no_auto')}</small>}
          {note === null ? null : (
            <form className="ks-owe" onSubmit={(ev) => { ev.preventDefault(); void q.confirm(note); }}>
              <small>{t('qr_paid_hint')}</small>
              <label>{t('qr_note')}<input autoFocus value={note} maxLength={500} placeholder={t('qr_note_ph')} onChange={(ev) => setNote(ev.target.value)} /></label>
              <div className="ks-chips"><Btn onClick={() => setNote(null)}>{t('qr_not_yet')}</Btn><Btn type="submit" tone="primary" disabled={q.busy !== null}>{t(q.busy === 'confirm' ? 'qr_confirming' : 'qr_confirm')}</Btn></div>
            </form>
          )}
        </div>
      </Sheet>
      <Confirm open={asking} title={t('qr_cancel_title', { no: order.sale_no })} consequence={t(sign(order.paid_total) > 0 ? 'qr_cancel_refund' : 'qr_cancel_text', { amount: showMoney(order.paid_total, f) })}
        confirmLabel={t('qr_cancel')} onConfirm={() => { setAsking(false); void q.cancel(); }} onCancel={() => setAsking(false)} />
    </div>
  );
}
