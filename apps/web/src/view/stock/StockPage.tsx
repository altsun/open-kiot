// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 04:22 PM Johnny Chu - Chu Hoàng Anh] L4-MAN-TON — VIEW khung nhóm màn Kho: chọn chi nhánh một lần, chuyển giữa Báo cáo tồn kho, Sổ kho theo mặt hàng, Thẻ kho chi tiết.
import type { ShellT } from '@bizcity/web-shell/i18n-core';
import { FilterKitStyles } from '@bizcity/web-shell/filter-kit';
import { useStock, type StockView } from '../../controller/stock/useStock';
import { useSaleT } from '../../i18n/sale';
import type { Identity } from '../../model/sale/api';
import type { Fmt } from '../../model/sale/money';
import { STOCK_TABS, stockHash, stockOf } from '../../model/stock/route';
import { BranchPick } from '../fund/FundPage';
import { CounterFrame, type CounterPageProps } from '../sale/CounterFrame';
import { CardTab } from './CardTab';
import { ExpiryTab } from './ExpiryTab';
import { MaxTab } from './MaxTab';
import { IssueTab } from './IssueTab';
import { LedgerTab } from './LedgerTab';
import { Waiting } from './parts';
import { ReportTab } from './ReportTab';
import { ShelfTab } from './ShelfTab';
import './stock.css';

export interface TabProps { v: StockView; t: ShellT; f: Fmt }

export function StockPage({ call, identity, hash, onSignedOut }: CounterPageProps & { identity?: Identity; hash: string }) {
  const v = useStock(call, identity);
  const { t, f } = useSaleT();
  const { tab, sku } = stockOf(hash);
  const p = { v, t, f };
  return (
    <CounterFrame c={v} here="stock" call={call} onSignedOut={onSignedOut} t={t} f={f}>
      {() => (
        <main className="ks-orders st">
          <FilterKitStyles />
          <nav className="st-tabs" aria-label={t('stock_screen')}>{STOCK_TABS.map((x) => <a key={x} href={stockHash(x)} aria-current={x === tab ? 'page' : undefined}>{t(`st_tab_${x}`)}</a>)}</nav>
          {v.mustPick ? <BranchPick v={v} t={t} />
            : !v.ready ? <Waiting error={v.error} title="st_failed" retry={v.retry} t={t} f={f} />
            : tab === 'so' ? <LedgerTab {...p} /> : tab === 'the' ? <CardTab {...p} sku={sku} /> : tab === 'dc' ? <IssueTab {...p} /> : tab === 'ke' ? <ShelfTab {...p} /> : tab === 'han' ? <ExpiryTab {...p} /> : tab === 'max' || tab === 'max-moi' ? <MaxTab key={tab} {...p} kind={tab === 'max' ? 'existing' : 'new_item'} /> : <ReportTab {...p} />}
        </main>
      )}
    </CounterFrame>
  );
}
