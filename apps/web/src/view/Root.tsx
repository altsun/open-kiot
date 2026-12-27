// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 11:15 AM Johnny Chu - Chu Hoàng Anh] P3-2 — VIEW gốc sau đăng nhập: #/ban-hang ⇒ màn bán, còn lại ⇒ khung quản trị. Bọc I18nProvider của lõi một lần cho cả hai.
import { useEffect, useState, type ComponentType } from 'react';
import { I18nProvider } from '@bizcity/web-shell/i18n';
import type { KeyedCall } from '../model/http';
import type { Identity } from '../model/sale/api';
import { isCustomersHash, isEinvoicesHash, isFundHash, isOrdersHash, isReturnsHash, isSaleHash, isShiftHash, isStockMoveHash, isTransferHash } from '../model/route';
import { App } from './App';
import { CustomersPage } from './customers/CustomersPage';
import { EinvoicesPage } from './einvoice/EinvoicesPage';
import { FundPage } from './fund/FundPage';
import { TransferPage } from './fund/TransferPage';
import { OrdersPage } from './orders/OrdersPage';
import { OnlinePage } from './online/OnlinePage';
import { isOnlineHash } from '../model/online/api';
import { BankTxnPage } from './bank-txn/BankTxnPage';
import { isBankTxnHash } from '../model/bank-txn/api';
import { QrConfigPage } from './qr-config/QrConfigPage';
import { isQrSetupHash } from '../model/qr-config/api';
import { ReturnsPage } from './returns/ReturnsPage';
import { SalePage } from './sale/SalePage';
import { ShiftPage } from './shift/ShiftPage';
import { isStockHash } from '../model/stock/route';
import { isReportHash } from '../model/report/route';
import { isOverviewHash } from '../model/report/overview';
import { OverviewPage } from './report/OverviewPage';
import { ReportsPage } from './report/ReportsPage';
import { isTrainingHash } from '../model/training';
import { TrainingPage } from './training/TrainingPage';
import { StockPage } from './stock/StockPage';
import { StockTransferPage } from './stock/StockTransferPage';
import { isSettingsHash } from '../model/settings/doc-code';
import { SettingsPage } from './settings/SettingsPage';

export interface ScreenProps { call: KeyedCall; identity?: Identity; hash: string; onSignedOut?: () => void }
/** Mỗi màn quầy một dòng; thêm màn thì thêm dòng ở đây, ở route.ts và ở MENU của CounterFrame. */
const SCREENS: readonly (readonly [(hash: string) => boolean, ComponentType<ScreenProps>])[] = [
  [isSaleHash, SalePage],
  [isOrdersHash, OrdersPage],
  [isCustomersHash, CustomersPage],
  [isReturnsHash, ReturnsPage],
  [isFundHash, FundPage],
  [isTransferHash, TransferPage],
  [isStockHash, StockPage],
  [isReportHash, ReportsPage],
  [isOverviewHash, OverviewPage],
  [isTrainingHash, TrainingPage],
  [isStockMoveHash, StockTransferPage],
  [isShiftHash, ShiftPage],
  [isQrSetupHash, QrConfigPage],
  [isBankTxnHash, BankTxnPage],
  [isOnlineHash, OnlinePage],
  [isEinvoicesHash, EinvoicesPage],
  [isSettingsHash, SettingsPage],
];

export function Root({ call, identity, onSignedOut }: { call: KeyedCall; identity?: Identity; onSignedOut?: () => void }) {
  const [hash, setHash] = useState(() => location.hash);
  useEffect(() => {
    const on = () => setHash(location.hash);
    addEventListener('hashchange', on);
    return () => removeEventListener('hashchange', on);
  }, []);
  const Screen = SCREENS.find(([is]) => is(hash))?.[1];
  return (
    <I18nProvider call={call}>
      {Screen ? <Screen call={call} identity={identity} hash={hash} onSignedOut={onSignedOut} /> : <App call={call} onSignedOut={onSignedOut} />}
    </I18nProvider>
  );
}
