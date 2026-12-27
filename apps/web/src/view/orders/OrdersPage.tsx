// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 11:55 AM Johnny Chu - Chu Hoàng Anh] L1-BILL — VIEW màn Đơn hàng của quầy: khoảng ngày, bảng lọc theo cột có dòng cộng, bấm dòng xem chi tiết. ADAPT open-pos@104b3075:react/src/features/orders/OrdersPage.tsx trên DataGrid + DateRange của lõi.
import type { ShellT } from '@bizcity/web-shell/i18n-core';
import { DataGrid, DataGridStyles, type Column } from '@bizcity/web-shell/data-grid';
import { DateRange, FilterKitStyles } from '@bizcity/web-shell/filter-kit';
import { Btn, State } from '@bizcity/web-shell/ui-kit';
import { useOrders, type Orders } from '../../controller/orders/useOrders';
import { useSaleT } from '../../i18n/sale';
import type { OrderRow } from '../../model/orders/api';
import { ORDERS_HASH, orderHash } from '../../model/route';
import type { Identity } from '../../model/sale/api';
import { cashierError } from '../../model/sale/errors';
import { showMoney, sum, type Fmt } from '../../model/sale/money';
import { CounterFrame, type CounterPageProps } from '../sale/CounterFrame';
import { OrderSheet } from './OrderSheet';

export function OrdersPage({ call, identity, hash, onSignedOut }: CounterPageProps & { identity?: Identity; hash: string }) {
  const o = useOrders(call, hash, identity);
  const { t, f } = useSaleT();
  return (
    <CounterFrame c={o} here="orders" call={call} onSignedOut={onSignedOut} t={t} f={f}
      overlay={<OrderSheet o={o} onClose={() => { location.hash = ORDERS_HASH; }} t={t} f={f} />}>
      {() => (
        <main className="ks-orders">
          <DataGridStyles /><FilterKitStyles />
          <div className="ks-filters">
            <DateRange from={o.range.from} to={o.range.to} remember={false} onChange={o.setRange} />
            <Btn disabled={o.list.busy} onClick={o.refresh}>{t(o.list.busy ? 'o_refreshing' : 'o_refresh')}</Btn>
          </div>
          <Table o={o} t={t} f={f} />
        </main>
      )}
    </CounterFrame>
  );
}

function Table({ o, t, f }: { o: Orders; t: ShellT; f: Fmt }) {
  const got = o.list.got;
  if (!got) return <State kind="loading" title={t('o_loading')} />;
  if ('error' in got) {
    const e = cashierError(got.error, [], t, f);
    return <State kind="error" error={{ message: t('o_failed'), hint: e.title, code: e.code }} action={<Btn tone="primary" onClick={o.refresh}>{t('retry')}</Btn>} />;
  }
  const { rows, truncated } = got.data;
  if (rows.length === 0) return <State kind="empty" title={t('o_none')} />;
  const columns: Column<OrderRow>[] = [
    { key: 'sale_no', header: t('o_code'), type: 'code', width: 180, footer: (r) => t('o_count', { n: r.length }) },
    { key: 'partner_name', header: t('o_customer'), width: 240, value: (r) => r.partner_name || t('walk_in') },
    { key: 'payment_status', header: t('o_status'), width: 160, value: (r) => t(`pay.${r.payment_status}`) },
    // Cộng bằng bigint trên chuỗi của máy chủ, không cộng số thực
    { key: 'total', header: t('o_total'), type: 'money', width: 160, value: (r) => Number(r.total), footer: (r) => <b data-testid="orders-total">{showMoney(sum(r.map((x) => x.total)), f)}</b> },
    { key: 'business_date', header: t('o_date'), type: 'date', width: 130 },
  ];
  return (
    <>
      {truncated ? <p className="ks-warn" role="alert">{t('o_cut', { n: rows.length })}</p> : null}
      <DataGrid rows={rows} columns={columns} rowKey={(r) => r.sale_id} storageKey="kiot.don-hang" format={f} onRowClick={(r) => { location.hash = orderHash(r.sale_id); }} />
    </>
  );
}
