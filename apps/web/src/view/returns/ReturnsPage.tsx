// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2027-01-01 12:28 AM Johnny Chu - Chu Hoàng Anh] L1-GIAO-DIEN-2 — tiêu đề màn và nút việc tách khỏi khối lọc.
// [2026-12-27 01:50 PM Johnny Chu - Chu Hoàng Anh] L1-TRA — VIEW màn Hoàn hàng: gõ mã đơn để hoàn, phiếu trong khoảng ngày có dòng cộng. ADAPT open-pos@104b3075:react/src/features/returns/ReturnsPage.tsx trên DataGrid + DateRange của lõi.
import { useState } from 'react';
import { DataGridStyles } from '@bizcity/web-shell/data-grid';
import { DateRange, FilterKitStyles } from '@bizcity/web-shell/filter-kit';
import { Btn } from '@bizcity/web-shell/ui-kit';
import { useReturns } from '../../controller/returns/useReturns';
import { useSaleT } from '../../i18n/sale';
import { isRequestsHash, REQUESTS_HASH } from '../../model/return-approval/api';
import { RETURNS_HASH, returnHash } from '../../model/route';
import type { Identity } from '../../model/sale/api';
import { CounterFrame, type CounterPageProps } from '../sale/CounterFrame';
import { RequestsList } from '../return-approval/RequestsList';
import { ReturnList } from './ReturnList';
import { ReturnSheet } from './ReturnSheet';
import { PageHead } from '../shell/PageHead';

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
          <PageHead title={t('returns')}>
            <Btn disabled={r.list.busy} onClick={r.refresh}>{t(r.list.busy ? 'o_refreshing' : 'o_refresh')}</Btn>
          </PageHead>
          <div className="ks-filters">
            <form className="ks-filters" onSubmit={(e) => { e.preventDefault(); if (code.trim()) location.hash = returnHash(code.trim().toUpperCase()); }}>
              <label className="bz-field">{t('o_code')}<input autoComplete="off" value={code} maxLength={40} onChange={(e) => setCode(e.target.value)} /></label>
              <Btn type="submit" tone="primary" disabled={!code.trim()}>{t('return_find')}</Btn>
            </form>
            <DateRange from={r.range.from} to={r.range.to} remember={false} onChange={r.setRange} />
          </div>
          {requests ? <RequestsList r={r} t={t} f={f} /> : <ReturnList r={r} t={t} f={f} />}
          {r.order ? <ReturnSheet key={r.order.no} r={r} quay={quay} order={r.order} onClose={() => { location.hash = RETURNS_HASH; }} t={t} f={f} /> : null}
        </main>
      )}
    </CounterFrame>
  );
}
