// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 01:50 PM Johnny Chu - Chu Hoàng Anh] L1-TRA — VIEW màn Hoàn hàng: gõ mã đơn để hoàn, phiếu trong khoảng ngày có dòng cộng. ADAPT open-pos@104b3075:react/src/features/returns/ReturnsPage.tsx trên DataGrid + DateRange của lõi.
import { useState } from 'react';
import type { ShellT } from '@bizcity/web-shell/i18n-core';
import { date } from '@bizcity/web-shell/format';
import { DataGrid, DataGridStyles, type Column } from '@bizcity/web-shell/data-grid';
import { DateRange, FilterKitStyles } from '@bizcity/web-shell/filter-kit';
import { Btn, State } from '@bizcity/web-shell/ui-kit';
import { useReturns, type Returns } from '../../controller/returns/useReturns';
import { useSaleT } from '../../i18n/sale';
import { RETURNS_MAX, type ReturnRow } from '../../model/returns/api';
import { isRequestsHash, REQUESTS_HASH } from '../../model/return-approval/api';
import { RETURNS_HASH, returnHash } from '../../model/route';
import type { Identity } from '../../model/sale/api';
import { cashierError } from '../../model/sale/errors';
import { showMoney, sum, type Fmt } from '../../model/sale/money';
import { CounterFrame, type CounterPageProps } from '../sale/CounterFrame';
import { RequestsList } from '../return-approval/RequestsList';
import { ReturnSheet } from './ReturnSheet';

export function ReturnsPage({ call, identity, hash, onSignedOut }: CounterPageProps & { identity?: Identity; hash: string }) {
  const r = useReturns(call, hash, identity);
  const { t, f } = useSaleT();
  const [code, setCode] = useState(''), requests = isRequestsHash(hash);
  return (
    <CounterFrame c={r} here="returns" call={call} onSignedOut={onSignedOut} t={t} f={f}>
      {(quay) => (
        <main className="ks-orders">
          <DataGridStyles /><FilterKitStyles />
          <nav className="ks-chips" aria-label={t('returns')}><a className="bz-btn" href={RETURNS_HASH} aria-current={requests ? undefined : 'page'}>{t('ra_tab_returns')}</a><a className="bz-btn" href={REQUESTS_HASH} aria-current={requests ? 'page' : undefined}>{t('ra_tab_requests')}</a></nav>
          <div className="ks-filters">
            <form className="ks-filters" onSubmit={(e) => { e.preventDefault(); if (code.trim()) location.hash = returnHash(code.trim().toUpperCase()); }}>
              <label className="bz-field">{t('o_code')}<input autoComplete="off" value={code} maxLength={40} onChange={(e) => setCode(e.target.value)} /></label>
              <Btn type="submit" tone="primary" disabled={!code.trim()}>{t('return_find')}</Btn>
            </form>
            <DateRange from={r.range.from} to={r.range.to} remember={false} onChange={r.setRange} />
            <Btn disabled={r.list.busy} onClick={r.refresh}>{t(r.list.busy ? 'o_refreshing' : 'o_refresh')}</Btn>
          </div>
          {requests ? <RequestsList r={r} t={t} f={f} /> : <List r={r} t={t} f={f} />}
          {r.order ? <ReturnSheet key={r.order.no} r={r} quay={quay} order={r.order} onClose={() => { location.hash = RETURNS_HASH; }} t={t} f={f} /> : null}
        </main>
      )}
    </CounterFrame>
  );
}

function List({ r, t, f }: { r: Returns; t: ShellT; f: Fmt }) {
  const { got } = r.list;
  if (!got) return <State kind="loading" title={t('return_loading')} />;
  if ('error' in got) {
    const e = cashierError(got.error, [], t, f);
    return <State kind="error" error={{ message: t('return_failed'), hint: e.title, code: e.code }} action={<Btn tone="primary" onClick={r.refresh}>{t('retry')}</Btn>} />;
  }
  const rows = got.data;
  if (rows.length === 0) return <State kind="empty" title={t('return_none')} />;
  const columns: Column<ReturnRow>[] = [
    { key: 'stt', header: t('stt'), width: 45, value: (x) => rows.indexOf(x) + 1 },
    { key: 'return_no', header: t('return_no'), type: 'code', width: 170, footer: (x) => t('return_count', { n: x.length }) },
    { key: 'sale_no', header: t('return_sale'), type: 'code', width: 170 },
    { key: 'quay', header: t('counter'), width: 100 },
    { key: 'total', header: t('o_total'), type: 'money', width: 110, value: (x) => Number(x.total), render: (x) => showMoney(x.total, f), footer: (x) => <b data-testid="returns-total">{showMoney(sum(x.map((y) => y.total)), f)}</b> },
    { key: 'item_count', header: t('return_items'), type: 'number', width: 80, footer: (x) => x.reduce((n, y) => n + y.item_count, 0) },
    { key: 'business_date', header: t('return_date'), width: 110, value: (x) => date(x.business_date, f) },
    { key: 'reason', header: t('return_reason'), width: 220, value: (x) => (x.late ? `${x.reason} (${t('return_late_tag')})` : x.reason) },
    { key: 'refund_method', header: t('return_by'), width: 150, value: (x) => t(`method.${x.refund_method}`) },
  ];
  return (
    <>
      {rows.length >= RETURNS_MAX ? <p className="ks-warn" role="alert">{t('return_cut', { n: rows.length })}</p> : null}
      <DataGrid rows={rows} columns={columns} rowKey={(x) => x.return_no} storageKey="kiot.hoan-hang" format={f} />
    </>
  );
}
