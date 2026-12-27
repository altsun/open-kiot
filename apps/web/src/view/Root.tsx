// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 11:15 AM Johnny Chu - Chu Hoàng Anh] P3-2 — VIEW gốc sau đăng nhập: #/ban-hang ⇒ màn bán, còn lại ⇒ khung quản trị. Bọc I18nProvider của lõi một lần cho cả hai.
import { useEffect, useState } from 'react';
import { I18nProvider } from '@bizcity/web-shell/i18n';
import type { KeyedCall } from '../model/http';
import type { Identity } from '../model/sale/api';
import { isCustomersHash, isFundHash, isOrdersHash, isReturnsHash, isSaleHash, isShiftHash, isTransferHash } from '../model/route';
import { App } from './App';
import { CustomersPage } from './customers/CustomersPage';
import { FundPage } from './fund/FundPage';
import { TransferPage } from './fund/TransferPage';
import { OrdersPage } from './orders/OrdersPage';
import { ReturnsPage } from './returns/ReturnsPage';
import { SalePage } from './sale/SalePage';
import { ShiftPage } from './shift/ShiftPage';

export function Root({ call, identity, onSignedOut }: { call: KeyedCall; identity?: Identity; onSignedOut?: () => void }) {
  const [hash, setHash] = useState(() => location.hash);
  useEffect(() => {
    const on = () => setHash(location.hash);
    addEventListener('hashchange', on);
    return () => removeEventListener('hashchange', on);
  }, []);
  return (
    <I18nProvider call={call}>
      {isSaleHash(hash) ? <SalePage call={call} identity={identity} hash={hash} onSignedOut={onSignedOut} />
        : isOrdersHash(hash) ? <OrdersPage call={call} identity={identity} hash={hash} onSignedOut={onSignedOut} />
        : isCustomersHash(hash) ? <CustomersPage call={call} identity={identity} hash={hash} onSignedOut={onSignedOut} />
        : isReturnsHash(hash) ? <ReturnsPage call={call} identity={identity} hash={hash} onSignedOut={onSignedOut} />
        : isFundHash(hash) ? <FundPage call={call} identity={identity} onSignedOut={onSignedOut} />
        : isTransferHash(hash) ? <TransferPage call={call} identity={identity} hash={hash} onSignedOut={onSignedOut} />
        : isShiftHash(hash) ? <ShiftPage call={call} identity={identity} onSignedOut={onSignedOut} />
        : <App call={call} onSignedOut={onSignedOut} />}
    </I18nProvider>
  );
}
