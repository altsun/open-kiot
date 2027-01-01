// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2027-01-01 12:28 AM Johnny Chu - Chu Hoàng Anh] L1-GIAO-DIEN-2 — tiêu đề màn và nút việc tách khỏi khối lọc.
// [2026-12-27 01:42 PM Johnny Chu - Chu Hoàng Anh] L1-KH2 — VIEW màn Khách hàng: tìm theo SĐT / tên không dấu, bảng lọc theo cột, bấm khách xem lịch sử mua. ADAPT open-pos@104b3075:react/src/features/customers/{CustomersPage,CustomerOrders}.tsx trên DataGrid của lõi.
// [2026-12-28 08:51 AM Johnny Chu - Chu Hoàng Anh] L1-KHACH-HANG — cột hạng, xuất Excel đúng các dòng đang lọc, điểm và hạng ở lịch sử mua (CustomersPage.tsx:40,85; CustomerOrders.tsx:63)
import { useRef, useState } from 'react';
import type { ShellT } from '@bizcity/web-shell/i18n-core';
import { dateTime } from '@bizcity/web-shell/format';
import { DataGrid, DataGridStyles, type Column } from '@bizcity/web-shell/data-grid';
import { FilterKitStyles } from '@bizcity/web-shell/filter-kit';
import { Btn, State } from '@bizcity/web-shell/ui-kit';
import { useCustomers, type Customers } from '../../controller/customers/useCustomers';
import { useSaleT } from '../../i18n/sale';
import { HISTORY_PAGE, LIST_MAX, type Customer, type CustomerOrder } from '../../model/customers/api';
import { customerSheet } from '../../model/customers/sheet';
import { stateOf } from '../../model/orders/api';
import { cannotReturn } from '../../model/returns/draft';
import { collectHash, orderHash, returnHash, sellToHash } from '../../model/route';
import type { Identity } from '../../model/sale/api';
import { cashierError } from '../../model/sale/errors';
import { showMoney, sign, type Fmt } from '../../model/sale/money';
import { showPoints } from '../../model/sale/points';
import { fileStamp, sheetFile } from '../../model/stock/sheet';
import { saveFile } from '../save-file';
import { CustomerSheet } from './CustomerSheet';
import { CounterFrame, type CounterPageProps } from '../sale/CounterFrame';
import { PageHead } from '../shell/PageHead';

type P = { x: Customers; t: ShellT; f: Fmt };

export function CustomersPage({ call, identity, hash, onSignedOut }: CounterPageProps & { identity?: Identity; hash: string }) {
  const x = useCustomers(call, hash, identity);
  const { t, f } = useSaleT();
  /** Các dòng đang hiện sau khi lọc theo cột. */
  const shown = useRef<Customer[]>([]);
  const [none, setNone] = useState(false);
  const excel = () => {
    const got = x.list.got, rows = got && 'data' in got && got.data.length ? shown.current : [];
    setNone(rows.length === 0);
    if (!rows.length) return;
    const head = ['stt', 'c_name', 'o_phone', 'c_tier', 'shift_orders', 'c_last', 'c_email', 'c_address'].map((k) => t(k));
    saveFile(sheetFile(`khach-hang-${fileStamp()}`, customerSheet(rows, head, (iso) => dateTime(iso, f))));
  };
  return (
    <CounterFrame c={x} here="customers" call={call} onSignedOut={onSignedOut} t={t} f={f}>
      {() => (
        <main className="ks-orders">
          <DataGridStyles /><FilterKitStyles />
          <PageHead title={t('customer_label')}>
            <Btn disabled={x.list.busy} onClick={x.refresh}>{t(x.list.busy ? 'o_refreshing' : 'o_refresh')}</Btn>
            <Btn onClick={excel}>{t('c_excel')}</Btn>
          </PageHead>
          <div className="ks-filters">
            <label className="bz-field">{t('c_find')}<input type="search" autoComplete="off" value={x.text} placeholder={t('c_find_ph')} onChange={(e) => x.setText(e.target.value)} /></label>
          </div>
          {none ? <p className="ks-warn" role="alert">{t('c_excel_none')}</p> : null}
          <List x={x} t={t} f={f} shown={shown} />
          {x.code ? <History x={x} t={t} f={f} /> : null}
        </main>
      )}
    </CounterFrame>
  );
}

function Failed({ error, title, x, t, f }: P & { error: unknown; title: string }) {
  const e = cashierError(error, [], t, f);
  return <State kind="error" error={{ message: title, hint: e.title, code: e.code }} action={<Btn tone="primary" onClick={x.refresh}>{t('retry')}</Btn>} />;
}

function List({ x, t, f, shown }: P & { shown: { current: Customer[] } }) {
  const { got } = x.list;
  if (!got) return <State kind="loading" title={t('c_loading')} />;
  if ('error' in got) return <Failed error={got.error} title={t('c_failed')} x={x} t={t} f={f} />;
  if (got.data.length === 0) return <State kind="empty" title={t('customer_none')} />;
  const columns: Column<Customer>[] = [
    { key: 'name', header: t('c_name'), width: 200 },
    { key: 'phone', header: t('o_phone'), width: 110 },
    { key: 'tier', header: t('c_tier'), width: 100 },
    { key: 'order_count', header: t('shift_orders'), type: 'number', width: 80 },
    { key: 'last_order_at', header: t('c_last'), width: 140, value: (r) => (r.last_order_at ? dateTime(r.last_order_at, f) : '') },
    { key: 'email', header: t('c_email'), width: 170 },
    { key: 'address', header: t('c_address'), width: 240 },
  ];
  return (
    <>
      {got.data.length >= LIST_MAX ? <p className="ks-warn" role="alert">{t('c_cut', { n: LIST_MAX })}</p> : null}
      <DataGrid rows={got.data} columns={columns} rowKey={(r) => r.code} storageKey="kiot.khach" format={f} viewRef={shown} onRowClick={x.pick} />
    </>
  );
}

function History({ x, t, f }: P) {
  const got = x.history;
  if (!got) return <State kind="loading" />;
  if ('error' in got) return <Failed error={got.error} title={t('c_history_failed')} x={x} t={t} f={f} />;
  const { customer: c, total, sum_total, items } = got.data;
  const canSell = Boolean(x.who?.permissions?.includes('kiot:ban-hang-lap')), pages = Math.max(1, Math.ceil(total / HISTORY_PAGE));
  const stat = (id: string, label: string, value: string) => <div><dt>{label}</dt><dd data-testid={id}>{value}</dd></div>;
  const columns: Column<CustomerOrder>[] = [
    { key: 'sale_no', header: t('o_code'), type: 'code', width: 185 },
    { key: 'created_at', header: t('o_created'), width: 140, value: (r) => dateTime(r.created_at, f) },
    { key: 'total', header: t('o_total'), type: 'money', width: 110, value: (r) => Number(r.total), render: (r) => showMoney(r.total, f) },
    ...(items.some((r) => sign(r.debt) > 0) ? [{ key: 'debt', header: t('method.CONGNO'), type: 'money' as const, width: 110, value: (r: CustomerOrder) => Number(r.debt), render: (r: CustomerOrder) => (sign(r.debt) > 0 ? <span className="ks-owed">{showMoney(r.debt, f)}</span> : null) }] : []),
    { key: 'sale_status', header: t('o_state'), width: 110, value: (r) => t(`state.${stateOf(r)}`) },
    { key: 'created_by_name', header: t('o_staff'), width: 110 },
    ...(canSell && items.some((r) => sign(r.debt_remaining) > 0) ? [{ key: 'collect', header: '', width: 100, render: (r: CustomerOrder) => (sign(r.debt_remaining) > 0 ? <Btn size="sm" onClick={(e) => { e.stopPropagation(); location.hash = collectHash(r.sale_id); }}>{t('dt_collect')}</Btn> : null) }] : []),
    { key: 'back', header: '', width: 110, render: (r) => (cannotReturn(r.sale_status) || r.sale_status === 'returned' ? null : <Btn size="sm" onClick={(e) => { e.stopPropagation(); location.hash = returnHash(r.sale_no, r.sale_id); }}>{t(r.sale_status === 'partially_returned' ? 'return_more' : 'returns')}</Btn>) },
  ];
  return (
    <section className="ks-history" aria-label={t('c_history', { name: c.name })}>
      <header><h2 className="ks-h1">{t('c_history', { name: c.name })}</h2><span>{[c.phone, c.tax_code, c.address].filter(Boolean).join(' · ')}</span>
        {x.canEdit && canSell ? <Btn title={t('cb_edit_hint')} onClick={() => x.setEditing(c)}>{t('cb_edit')}</Btn> : null}
        {c.phone ? <Btn tone="primary" title={t('next_sale_hint')} onClick={() => { location.hash = sellToHash(c.code); }}>{t('next_sale')}</Btn> : null}</header>
      {x.editing ? <CustomerSheet api={x.api} ask={{ edit: x.editing }} canEdit onDone={() => { x.setEditing(null); x.refresh(); }} onClose={() => x.setEditing(null)} t={t} f={f} /> : null}
      <dl className="ks-stats">{stat('c-orders', t('shift_orders'), String(total))}{stat('c-spent', t('c_spent'), showMoney(sum_total, f))}
        {stat('c-points', x.points ? t('c_points_of', { tier: x.points.tier.name }) : t('c_points'), x.points ? showPoints(x.points.available, f) : '…')}</dl>
      {items.length === 0 ? <State kind="empty" title={t('c_no_order')} /> : <DataGrid rows={items} columns={columns} rowKey={(r) => r.sale_id} storageKey="kiot.khach-don" format={f} onRowClick={(r) => { location.hash = orderHash(r.sale_id); }} />}
      {pages > 1 ? <div className="ks-chips"><Btn size="sm" disabled={x.page <= 1} onClick={() => x.toPage(x.page - 1)}>{t('c_newer')}</Btn><span>{t('c_page', { n: x.page, of: pages })}</span><Btn size="sm" disabled={x.page >= pages} onClick={() => x.toPage(x.page + 1)}>{t('c_older')}</Btn></div> : null}
    </section>
  );
}
