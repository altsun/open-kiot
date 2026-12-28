// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 10:08 AM Johnny Chu - Chu Hoàng Anh] L2-ONLINE-BAN — VIEW dải báo trên màn bán: hoá đơn đang mở thuộc đơn online nào, còn gì phải đối chiếu; hoặc vì sao không mở được hoá đơn.
import type { ShellT } from '@bizcity/web-shell/i18n-core';
import { Btn } from '@bizcity/web-shell/ui-kit';
import type { OnlineBillState } from '../../controller/online/useOnlineBill';
import { ONLINE_HASH } from '../../model/online/api';
import type { CartTab } from '../../model/sale/cart';
import { cashierError } from '../../model/sale/errors';
import { showMoney, type Fmt } from '../../model/sale/money';

export function BillNote({ x, tab, shipShown, t, f }: { x: OnlineBillState; tab: CartTab; /** Cửa hàng thu hộ tiền ship: phí đã nằm ở ô tiền ship, khỏi nhắc. */ shipShown: boolean; t: ShellT; f: Fmt }) {
  const { refused: r } = x, o = tab.online, e = r?.kind === 'failed' ? cashierError(r.error, [], t, f) : null;
  return (
    <>
      {x.busy ? <p className="ks-warn" role="status">{t('ol_b_busy')}</p> : null}
      {r ? <p className="ks-err" role="alert" data-testid="online-refused">{e ? t('ol_b_failed', { why: [e.title, e.hint].filter(Boolean).join('. ') }) : r.kind === 'closed' ? t('ol_b_closed', { code: r.code, status: t(`ol_s.${r.status}`) }) : r.kind === 'failed' ? null : t(`ol_b_${r.kind}`, { code: r.code })}{' '}
        <a href={ONLINE_HASH}>{t('ol_b_back')}</a> <Btn size="sm" onClick={x.dismiss}>{t('ol_b_hide')}</Btn></p> : null}
      {o ? (
        <div className="ks-swap-banner" data-testid="online-bill">
          <em>{t('ol_b_tag', { code: o.code })}</em> <span>{t('ol_b_hint')}</span>
          {o.missing.length ? <b className="ks-err">{t('ol_b_missing', { skus: o.missing.join(', ') })}</b> : null}
          {o.notice ? <b>{t(o.notice.reference ? 'ol_b_paid_ref' : 'ol_b_paid', { amount: showMoney(o.notice.amount, f), ref: o.notice.reference })}</b> : null}
          {tab.ship && !shipShown ? <b>{t('ol_b_ship', { amount: showMoney(tab.ship, f) })}</b> : null}
        </div>
      ) : null}
    </>
  );
}
