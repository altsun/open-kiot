// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 11:15 AM Johnny Chu - Chu Hoàng Anh] P3-2 — VIEW gốc sau đăng nhập: #/ban-hang (và địa chỉ trống) ⇒ màn bán, #/quan-tri và #/<mô-đun>.<màn> ⇒ khung quản trị. Bọc I18nProvider của lõi một lần cho cả hai.
import { lazy, Suspense, useEffect, useState, type ComponentType } from 'react';
import { I18nProvider } from '@bizcity/web-shell/i18n';
import type { KeyedCall } from '../model/http';
import type { Identity } from '../model/sale/api';
import { isAdminHash, isCustomersHash, isEinvoicesHash, isFundHash, isHomeHash, isLookupHash, isOrdersHash, isReturnsHash, isSaleHash, isShiftHash, isStockMoveHash, isTransferHash } from '../model/route';
import { isCustomersHash, isEinvoicesHash, isFundHash, isOrdersHash, isReturnsHash, isSaleHash, isShiftHash, isStockMoveHash, isTransferHash } from '../model/route';
import { AdminGate } from './AdminGate';
import { CustomersPage } from './customers/CustomersPage';
import { EinvoicesPage } from './einvoice/EinvoicesPage';
import { FundPage } from './fund/FundPage';
import { TransferPage } from './fund/TransferPage';
import { OrdersPage } from './orders/OrdersPage';
import { BankTxnPage } from './bank-txn/BankTxnPage';
import { isBankTxnHash } from '../model/bank-txn/api';
import { isQrSetupHash } from '../model/qr-config/api';
import { SalePage } from './sale/SalePage';
import { isStockHash } from '../model/stock/route';
import { isReportHash } from '../model/report/route';
import { isOverviewHash } from '../model/report/overview';
import { isTrainingHash } from '../model/training';
import { isSettingsHash } from '../model/settings/doc-code';
import { NotFound, ScreenGuard } from './shell/ScreenGuard';
import { TabPane } from './shell/TabPane';
import { PageTabsContext, usePageTabs } from '../controller/shell/usePageTabs';
import { SALE_TAB } from '../model/page-tabs';
import { vi } from '../i18n/vi';

// [2026-12-27 07:41 PM Johnny Chu - Chu Hoàng Anh] L1-KHUNG — màn bán nằm sẵn trong gói chính; các màn khác tải khi mở. Tệp màn không tải được thì ScreenGuard lo.
const App = lazy(() => import('./App').then((m) => ({ default: m.App })));
const CustomersPage = lazy(() => import('./customers/CustomersPage').then((m) => ({ default: m.CustomersPage })));
const EinvoicesPage = lazy(() => import('./einvoice/EinvoicesPage').then((m) => ({ default: m.EinvoicesPage })));
const FundPage = lazy(() => import('./fund/FundPage').then((m) => ({ default: m.FundPage })));
const TransferPage = lazy(() => import('./fund/TransferPage').then((m) => ({ default: m.TransferPage })));
const LookupPage = lazy(() => import('./customers/LookupPage').then((m) => ({ default: m.LookupPage })));
const OrdersPage = lazy(() => import('./orders/OrdersPage').then((m) => ({ default: m.OrdersPage })));
const ReturnsPage = lazy(() => import('./returns/ReturnsPage').then((m) => ({ default: m.ReturnsPage })));
const ShiftPage = lazy(() => import('./shift/ShiftPage').then((m) => ({ default: m.ShiftPage })));
const StockPage = lazy(() => import('./stock/StockPage').then((m) => ({ default: m.StockPage })));
const StockTransferPage = lazy(() => import('./stock/StockTransferPage').then((m) => ({ default: m.StockTransferPage })));
const SettingsPage = lazy(() => import('./settings/SettingsPage').then((m) => ({ default: m.SettingsPage })));
const QrConfigPage = lazy(() => import('./qr-config/QrConfigPage').then((m) => ({ default: m.QrConfigPage })));
const OverviewPage = lazy(() => import('./report/OverviewPage').then((m) => ({ default: m.OverviewPage })));
const ReportsPage = lazy(() => import('./report/ReportsPage').then((m) => ({ default: m.ReportsPage })));
const TrainingPage = lazy(() => import('./training/TrainingPage').then((m) => ({ default: m.TrainingPage })));
const BankTxnPage = lazy(() => import('./bank-txn/BankTxnPage').then((m) => ({ default: m.BankTxnPage })));

export interface ScreenProps { call: KeyedCall; identity?: Identity; hash: string; onSignedOut?: () => void }
/** Mỗi màn quầy một dòng; thêm màn thì thêm dòng ở đây, ở route.ts và ở MENU của CounterFrame. */
const SCREENS: readonly (readonly [(hash: string) => boolean, ComponentType<ScreenProps>])[] = [
  [(hash) => isSaleHash(hash) || isHomeHash(hash), SalePage],
  [isOrdersHash, OrdersPage],
  [isCustomersHash, CustomersPage],
  [isLookupHash, LookupPage],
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
  [isEinvoicesHash, EinvoicesPage],
  [isSettingsHash, SettingsPage],
];

const screenOf = (hash: string) => SCREENS.find(([is]) => is(hash))?.[1];
const isPage = (hash: string) => screenOf(hash) !== undefined;

// [2026-12-27 07:55 PM Johnny Chu - Chu Hoàng Anh] L1-TAB — mỗi màn quầy đã mở là một tab còn sống (giữ bộ lọc); màn bán luôn dựng mới từ giỏ đã lưu, để giá, tồn, ca là số mới nhất.
export function Root({ call, identity, onSignedOut }: { call: KeyedCall; identity?: Identity; onSignedOut?: () => void }) {
  const [hash, setHash] = useState(() => location.hash);
  useEffect(() => {
    const on = () => setHash(location.hash);
    addEventListener('hashchange', on);
    return () => removeEventListener('hashchange', on);
  }, []);
  const tabs = usePageTabs(call, hash, isPage);
  const screen = (at: string, Screen = screenOf(at)) => (
    <ScreenGuard at={at}>
      <Suspense fallback={<div className="bz-state bz-loading" role="status">{vi.loadingScreen}</div>}>
        {Screen ? <Screen call={call} identity={identity} hash={at} onSignedOut={onSignedOut} /> : isAdminHash(at) ? <App call={call} onSignedOut={onSignedOut} /> : <NotFound />}
      </Suspense>
    </ScreenGuard>
  );
  return (
    <I18nProvider call={call}>
      <PageTabsContext.Provider value={tabs}>
        {tabs.tabs.filter((x) => x.seen).map((x) => <TabPane key={`${x.key}:${x.gen}`} tab={x.key} shown={tabs.active === x.key}>{screen(x.hash)}</TabPane>)}
        {tabs.active === null || tabs.active === SALE_TAB ? screen(hash) : null}
      </PageTabsContext.Provider>
      {Screen ? <Screen call={call} identity={identity} hash={hash} onSignedOut={onSignedOut} /> : <AdminGate call={call} identity={identity} onSignedOut={onSignedOut} />}
    </I18nProvider>
  );
}
