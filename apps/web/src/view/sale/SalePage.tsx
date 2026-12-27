// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 11:13 AM Johnny Chu - Chu Hoàng Anh] P3-2 — VIEW màn bán: đầu trang, thanh tab, ô tìm, bảng dòng, khung thanh toán. Chỉ nhận dữ liệu từ useSale, không fetch.
import { State } from '@bizcity/web-shell/ui-kit';
import { useSale } from '../../controller/sale/useSale';
import { useSaleT } from '../../i18n/sale';
import type { Identity } from '../../model/sale/api';
import { cashierError } from '../../model/sale/errors';
import { balanceOf } from '../../model/sale/split';
import { CashSheet } from './CashSheet';
import { CounterFrame, type CounterPageProps } from './CounterFrame';
import { LinesTable } from './LinesTable';
import { PayPanel } from './PayPanel';
import { ReceiptSheet } from './ReceiptSheet';
import { SaleTabs } from './SaleTabs';
import { SaleToolbar } from './SaleToolbar';
import { CustomerBlock } from './CustomerBlock';
import { GiftSheet, ReasonSheet } from './ManualSheets';
import { SplitSheet } from './SplitSheet';

export function SalePage({ call, identity, onSignedOut }: CounterPageProps & { identity?: Identity }) {
  const s = useSale(call, identity);
  const { t, f } = useSaleT();
  return (
    <CounterFrame c={s} here="sale" lockCounter={Object.keys(s.checkout.sending).length > 0} call={call} onSignedOut={onSignedOut} t={t} f={f}>
      {() => <Body s={s} t={t} f={f} />}
    </CounterFrame>
  );
}

type Tr = ReturnType<typeof useSaleT>;

function Body({ s, t, f }: { s: ReturnType<typeof useSale> } & Pick<Tr, 't' | 'f'>) {
  if (s.cart.phase === 'waiting') return <State kind="empty" title={t('other_window')} desc={t('other_window_hint')} />;
  if (s.cart.phase === 'loading') return <State kind="loading" />;
  const { manual } = s;
  const asked = manual?.kind === 'discount' ? s.tab.lines.find((l) => l.key === manual.key) : undefined;
  const failure = s.checkout.failure?.tabId === s.tab.id ? cashierError(s.checkout.failure.error, s.tab.lines, t, f) : null;
  const quoteError = s.quote.status === 'error' ? cashierError(s.quote.error, s.tab.lines, t, f) : null;
  return (
    <>
      <SaleToolbar s={s} t={t} f={f} />
      <SaleTabs s={s} t={t} />
      <div className="ks-body">
        <section className="ks-left">
          {s.cart.saved ? null : <p className="ks-warn" role="alert">{t('not_saved')}</p>}
          <LinesTable s={s} bad={(failure ?? quoteError)?.lineKeys ?? []} t={t} f={f} />
          <CustomerBlock s={s} t={t} f={f} />
        </section>
        <PayPanel s={s} failure={failure} quoteError={quoteError} t={t} f={f} />
      </div>
      {s.dialog === 'TM' ? <CashSheet s={s} t={t} f={f} /> : null}
      {s.dialog && s.dialog !== 'TM' ? <SplitSheet key={s.dialog} s={s} balance={balanceOf(s.dialog)} t={t} f={f} /> : null}
      {s.manual?.kind === 'gift' ? <GiftSheet s={s} t={t} f={f} /> : null}
      {asked ? <ReasonSheet key={asked.key} name={asked.name} initial={asked.reason ?? ''} onSave={s.saveDiscount} onClose={s.closeManual} t={t} /> : null}
      <ReceiptSheet s={s} receipt={s.checkout.receipt?.receipt ?? null} sends={s.checkout.receipt?.sends ?? 1} onNext={s.checkout.nextReceipt} t={t} f={f} />
    </>
  );
}
