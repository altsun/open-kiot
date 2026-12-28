// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 01:20 AM Johnny Chu - Chu Hoàng Anh] L2-DON-VIEC — VIEW mã VietQR cho phần còn nợ của đơn (OpenPOS tgs_pos_create_order_payment_qr): chỉ đưa mã cho khách quét, chưa ghi khoản thu nào. Nhận được tiền thì thu ở hộp Thu nợ.
import type { ShellT } from '@bizcity/web-shell/i18n-core';
import { Btn, Sheet, State } from '@bizcity/web-shell/ui-kit';
import { useLoaded } from '../../controller/useLoaded';
import type { OrderDetail, OrdersApi, QrCode } from '../../model/orders/api';
import { cashierError } from '../../model/sale/errors';
import { showMoney, type Fmt } from '../../model/sale/money';
import { topOnly } from '../top-only';
import { QrImage } from './QrImage';

export function DebtQr({ api, d, onCollect, onClose, t, f }: { api: OrdersApi; d: OrderDetail; onCollect: () => void; onClose: () => void; t: ShellT; f: Fmt }) {
  const { got } = useLoaded<QrCode>(d.sale_id, () => api.qrCode(d.sale_id));
  const code = got && 'data' in got ? got.data : null, e = got && 'error' in got ? cashierError(got.error, [], t, f) : null;
  return (
    <Sheet open title={t('ol_debt_qr_title', { no: d.sale_no })} onClose={topOnly(onClose)}
      footer={<><Btn onClick={onClose}>{t('o_close')}</Btn><Btn tone="primary" onClick={onCollect}>{t('dt_open')}</Btn></>}>
      {e ? <State kind="error" error={{ message: e.title, hint: e.hint, code: e.code }} /> : !code ? <State kind="loading" /> : (
        <div className="ks-form ks-result" data-testid="debt-qr">
          <QrImage code={code} t={t} />
          <p data-big><span>{t('qr_amount')}</span><b data-testid="debt-qr-amount">{showMoney(code.amount, f)}</b></p>
          <p><span>{t('qr_content')}</span><b>{code.content}</b></p>
          <small>{t('ol_debt_qr_hint')}</small>
        </div>
      )}
    </Sheet>
  );
}
