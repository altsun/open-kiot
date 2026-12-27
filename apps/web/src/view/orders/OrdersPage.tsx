// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 11:55 AM Johnny Chu - Chu Hoàng Anh] L1-BILL — VIEW màn Đơn hàng của quầy: khoảng ngày, bảng lọc theo cột có dòng cộng, bấm dòng xem chi tiết. ADAPT open-pos@104b3075:react/src/features/orders/OrdersPage.tsx trên DataGrid + DateRange của lõi.
import type { ShellT } from '@bizcity/web-shell/i18n-core';
import { dateTime } from '@bizcity/web-shell/format';
import { DataGrid, DataGridStyles, type Column } from '@bizcity/web-shell/data-grid';
import { DateRange, FilterKitStyles } from '@bizcity/web-shell/filter-kit';
import { Btn, State } from '@bizcity/web-shell/ui-kit';
import { useOrders, type Orders } from '../../controller/orders/useOrders';
import { useSaleT } from '../../i18n/sale';
import { ORDER_STATES, stateOf, type OrderRow, type OrderState } from '../../model/orders/api';
import { ORDERS_HASH, orderHash, sellNextHash } from '../../model/route';
import type { Identity } from '../../model/sale/api';
import { cashierError } from '../../model/sale/errors';
import { showMoney, showQty, sign, sum, sumQty, type Fmt } from '../../model/sale/money';
import { unpaidOf } from '../../model/sale/qr';
import { CounterFrame, type CounterPageProps } from '../sale/CounterFrame';
import { PrintNotice } from '../print/PrintNotice';
import { OrderSheet } from './OrderSheet';
import { QrSheet } from './QrSheet';

export function OrdersPage({ call, identity, hash, onSignedOut }: CounterPageProps & { identity?: Identity; hash: string }) {
  const o = useOrders(call, hash, identity);
  const { t, f } = useSaleT();
  return (
    <CounterFrame c={o} here="orders" call={call} onSignedOut={onSignedOut} t={t} f={f}
      overlay={o.qrOpen
        ? <QrSheet api={o.api} order={o.qrOpen} canCancel={o.canCancel} onPaid={o.leaveQr} onCancelled={o.leaveQr} onClose={o.leaveQr} t={t} f={f} />
        : <OrderSheet o={o} onClose={() => { location.hash = ORDERS_HASH; }} t={t} f={f} />}>
      {() => (
        <main className="ks-orders">
          <DataGridStyles /><FilterKitStyles /><PrintNotice t={t} />
          <div className="ks-filters">
            <DateRange from={o.range.from} to={o.range.to} remember={false} onChange={o.setRange} />
            <label className="bz-field">{t('o_state')}<select value={o.state} onChange={(e) => o.setState(e.target.value as OrderState | '')}><option value="">{t('o_status_all')}</option>{ORDER_STATES.map((x) => <option key={x} value={x}>{t(`state.${x}`)}</option>)}</select></label>
            <Btn disabled={o.list.busy} onClick={o.refresh}>{t(o.list.busy ? 'o_refreshing' : 'o_refresh')}</Btn>
          </div>
          <Table o={o} t={t} f={f} />
        </main>
      )}
    </CounterFrame>
  );
}

/** Hình thức thu của đơn, nối bằng dấu cộng (OpenPOS paymentText). */
const paidBy = (r: OrderRow, t: ShellT) => [...r.payments.map((p) => t(`method.${p.method}`)), ...(sign(r.qr_waiting) > 0 ? [t('method.QR')] : []), ...(sign(r.debt) > 0 ? [t('method.CONGNO')] : [])].join(' + ');

function Table({ o, t, f }: { o: Orders; t: ShellT; f: Fmt }) {
  const got = o.list.got;
  if (!got) return <State kind="loading" title={t('o_loading')} />;
  if ('error' in got) {
    const e = cashierError(got.error, [], t, f);
    return <State kind="error" error={{ message: t('o_failed'), hint: e.title, code: e.code }} action={<Btn tone="primary" onClick={o.refresh}>{t('retry')}</Btn>} />;
  }
  const { rows, truncated } = got.data;
  if (rows.length === 0) return <State kind="empty" title={t('o_none')} />;
  const total = (r: OrderRow[], pick: (x: OrderRow) => string, id: string) => <b data-testid={id}>{showMoney(sum(r.map(pick)), f)}</b>; // cộng bằng bigint trên chuỗi của máy chủ
  const columns: Column<OrderRow>[] = [
    { key: 'stt', header: t('stt'), width: 45, value: (r) => rows.indexOf(r) + 1 },
    { key: 'sale_no', header: t('o_code'), type: 'code', width: 185, value: (r) => (stateOf(r) === 'completed' ? r.sale_no : `${r.sale_no} (${t(`state.${stateOf(r)}`)})`), footer: (r) => t('o_count', { n: r.length }) },
    { key: 'partner_name', header: t('o_customer'), width: 140, value: (r) => r.partner_name || t('walk_in') },
    { key: 'partner_phone', header: t('o_phone'), width: 105 },
    { key: 'payments', header: t('o_status'), width: 160, value: (r) => paidBy(r, t) },
    { key: 'total', header: t('o_total'), type: 'money', width: 95, value: (r) => Number(r.total), footer: (r) => total(r, (x) => x.total, 'orders-total') },
    { key: 'paid_total', header: t('o_paid'), type: 'money', width: 95, value: (r) => Number(r.paid_total), render: (r) => showMoney(r.paid_total, f), footer: (r) => total(r, (x) => x.paid_total, 'orders-paid') },
    { key: 'debt', header: t('o_unpaid'), type: 'money', width: 95, value: (r) => Number(unpaidOf(r)), render: (r) => <span className={sign(unpaidOf(r)) > 0 ? 'ks-owed' : undefined}>{showMoney(unpaidOf(r), f)}</span>, footer: (r) => total(r, unpaidOf, 'orders-unpaid') },
    { key: 'items', header: t('o_items'), type: 'number', width: 65, value: (r) => Number(r.items), footer: (r) => showQty(sumQty(r.map((x) => x.items)), f) },
    { key: 'created_at', header: t('o_created'), width: 130, value: (r) => dateTime(r.created_at, f) },
    { key: 'created_by_name', header: t('o_staff'), width: 90 },
    { key: 'next', header: '', width: 90, render: (r) => (r.partner_phone
      ? <Btn size="sm" title={t('next_sale_hint')} aria-label={t('next_sale_for', { name: r.partner_name })} onClick={(e) => { e.stopPropagation(); location.hash = sellNextHash(r.sale_id); }}>{t('next_sale')}</Btn>
      : <span title={t('next_none')}>-</span>) },
  ];
  return (
    <>
      {truncated ? <p className="ks-warn" role="alert">{t('o_cut', { n: rows.length })}</p> : null}
      <DataGrid rows={rows} columns={columns} rowKey={(r) => r.sale_id} storageKey="kiot.don-hang" format={f} onRowClick={(r) => { location.hash = orderHash(r.sale_id); }} />
    </>
  );
}
