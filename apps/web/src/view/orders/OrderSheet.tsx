// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 11:55 AM Johnny Chu - Chu Hoàng Anh] L1-BILL — VIEW chi tiết một đơn đã lưu và nút In lại bill. ADAPT open-pos@104b3075:react/src/features/orders/OrderDetailDialog.tsx.
import type { ReactNode } from 'react';
import type { ShellT } from '@bizcity/web-shell/i18n-core';
import { dateTime } from '@bizcity/web-shell/format';
import { Btn, Sheet, State } from '@bizcity/web-shell/ui-kit';
import { cashierOf } from '../../controller/print/useBill';
import type { Orders } from '../../controller/orders/useOrders';
import { stateOf, type OrderDetail } from '../../model/orders/api';
import { cannotReturn } from '../../model/returns/draft';
import { returnHash } from '../../model/route';
import { cashierError } from '../../model/sale/errors';
import { CollectSheet } from '../debt/DebtSheets';
import { MoneyRows } from '../debt/MoneyRows';
import { isWaiting } from '../../model/sale/qr';
import { showMoney, showQty, sign, type Fmt } from '../../model/sale/money';

interface Props { o: Orders; onClose: () => void; t: ShellT; f: Fmt }

export function OrderSheet({ o, onClose, t, f }: Props) {
  if (!o.openId) return null;
  const d = o.detail && 'data' in o.detail ? o.detail.data : null;
  if (d && o.collecting && o.canSell && sign(d.debt_remaining) > 0) return <CollectSheet call={o.call} scope={o.scope} order={d} onDone={o.reread} onClose={() => o.setCollecting(false)} t={t} f={f} />;
  const footer = <>{d && o.canSell && sign(d.debt_remaining) > 0 && !isWaiting(d) ? <Btn onClick={() => o.setCollecting(true)}>{t('dt_open')}</Btn> : null}{d && isWaiting(d) ? <Btn onClick={o.openQr}>{t('qr_open')}</Btn> : null}{d && !cannotReturn(d.sale_status) ? <Btn onClick={() => { location.hash = returnHash(d.sale_no, d.sale_id); }}>{t('returns')}</Btn> : null}<Btn disabled={!o.bill} onClick={o.reprint}>{t('reprint')}</Btn><Btn tone="primary" onClick={onClose}>{t('o_close')}</Btn></>;
  return (
    <Sheet open title={d ? t('o_detail', { no: d.sale_no }) : t('o_detail_loading')} onClose={onClose} footer={footer}>
      {d ? <Detail o={o} d={d} seller={cashierOf(d, o.who)} t={t} f={f} /> : o.detail && 'error' in o.detail ? <Failed error={o.detail.error} t={t} f={f} /> : <State kind="loading" />}
    </Sheet>
  );
}

function Failed({ error, t, f }: { error: unknown; t: ShellT; f: Fmt }) {
  const e = cashierError(error, [], t, f);
  const missing = (error as { status?: number }).status === 404;
  return <State kind="error" error={{ message: missing ? t('o_not_found') : e.title, hint: missing ? undefined : e.hint, code: e.code }} />;
}

function Detail({ o, d, seller, t, f }: { o: Orders; d: OrderDetail; seller?: string; t: ShellT; f: Fmt }) {
  const row = (label: string, value: ReactNode, big = false) => <p key={label} data-big={big || undefined}><span>{label}</span><b>{value}</b></p>;
  return (
    <div className="ks-form ks-result" data-testid="order-detail" data-sale-id={d.sale_id}>
      {stateOf(d) !== 'completed' ? row(t('o_state'), t(`state.${stateOf(d)}`)) : null}
      {d.void_reason ? row(t('o_void_reason'), d.void_reason) : null}
      {row(t('customer'), d.partner_name || t('walk_in'))}
      {d.partner_phone ? row(t('o_phone'), d.partner_phone) : null}
      {row(t('o_created'), dateTime(d.created_at, f))}
      {seller ? row(t('o_seller'), seller) : null}
      <div className="ks-lines">
        <table>
          <thead><tr><th>{t('item')}</th><th className="ks-num">{t('qty')}</th><th className="ks-num">{t('price')}</th><th className="ks-num">{t('discount')}</th><th className="ks-num">{t('amount')}</th></tr></thead>
          <tbody>
            {d.lines.map((l) => (
              <tr key={l.line_key}>
                <td>{l.name} {l.is_gift ? <em>{t('o_gift')}</em> : null}<small>{l.sku} · {l.unit}</small></td>
                <td className="ks-num">{showQty(l.qty, f)}</td><td className="ks-num">{showMoney(l.unit_price_gross, f)}</td>
                <td className="ks-num">{showMoney(l.discount_gross, f)}</td><td className="ks-num">{showMoney(l.gross, f)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {row(t('goods_and_tax'), `${showMoney(d.totals.before_tax, f)} / ${showMoney(d.totals.tax, f)}`)}
      {row(t('sum'), showMoney(d.totals.total, f), true)}
      {sign(d.offset) > 0 ? row(t('o_offset'), showMoney(d.offset, f)) : null}
      <MoneyRows d={d} call={o.call} scope={o.scope} canSell={o.canSell} onChanged={o.reread} t={t} f={f} />
      {isWaiting(d) ? row(t('o_qr_wait'), showMoney(d.qr!.amount, f)) : null}
    </div>
  );
}
