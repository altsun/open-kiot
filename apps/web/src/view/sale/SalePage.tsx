// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 11:13 AM Johnny Chu - Chu Hoàng Anh] P3-2 — VIEW màn bán: đầu trang, thanh tab, ô tìm, bảng dòng, khung thanh toán. Chỉ nhận dữ liệu từ useSale, không fetch.
import { SignOutButton } from '@bizcity/web-shell/auth-screen';
import { LocaleSwitch } from '@bizcity/web-shell/i18n';
import { Btn, State } from '@bizcity/web-shell/ui-kit';
import { TOKENS_CSS } from '@bizcity/web-shell/ui-kit-tokens';
import { UI_KIT_CSS } from '@bizcity/web-shell/ui-kit-css';
import { useSale } from '../../controller/sale/useSale';
import { useSaleT } from '../../i18n/sale';
import type { KeyedCall } from '../../model/http';
import type { Identity } from '../../model/sale/api';
import { cashierError } from '../../model/sale/errors';
import { balanceOf } from '../../model/sale/split';
import { CashSheet } from './CashSheet';
import { LinesTable } from './LinesTable';
import { PayPanel } from './PayPanel';
import { ReceiptSheet } from './ReceiptSheet';
import { SaleTabs } from './SaleTabs';
import { SaleToolbar } from './SaleToolbar';
import { SplitSheet } from './SplitSheet';
import './sale.css';

export function SalePage({ call, identity, onSignedOut }: { call: KeyedCall; identity?: Identity; onSignedOut?: () => void }) {
  const s = useSale(call, identity);
  const { t, f } = useSaleT();
  return (
    <div className="ks">
      <style>{TOKENS_CSS}{UI_KIT_CSS}</style>
      <header className="ks-top">
        <b>Open-Kiot</b>
        {s.counters && s.counters.length > 0 ? (
          <label className="ks-counter">{t('counter')}
            <select value={s.quay ?? ''} disabled={Object.keys(s.checkout.sending).length > 0} onChange={(e) => s.chooseCounter(e.target.value)}>
              {s.quay ? null : <option value="" disabled>{t('pick_counter')}</option>}
              {s.counters.map((c) => <option key={c.code} value={c.code}>{c.name} ({c.code})</option>)}
            </select>
          </label>
        ) : null}
        <span className="ks-gap" />
        <a href="#/">{t('admin')}</a>
        {s.who ? <span className="ks-who">{t('cashier')}: <b>{s.who.userName}</b></span> : null}
        <LocaleSwitch className="ks-locale" />
        {onSignedOut ? <SignOutButton call={call} onSignedOut={onSignedOut} /> : null}
      </header>
      <Body s={s} t={t} f={f} />
    </div>
  );
}

type Tr = ReturnType<typeof useSaleT>;

function Body({ s, t, f }: { s: ReturnType<typeof useSale> } & Pick<Tr, 't' | 'f'>) {
  if (s.bootError) {
    const e = cashierError(s.bootError, [], t, f);
    return <State kind="error" error={{ message: e.title, hint: e.hint, code: e.code }} action={<Btn tone="primary" onClick={s.reload}>{t('retry')}</Btn>} />;
  }
  if (!s.counters) return <State kind="loading" />;
  if (s.counters.length === 0) return <State kind="empty" title={t('no_counter')} desc={t('no_counter_hint')} action={<Btn onClick={s.reload}>{t('retry')}</Btn>} />;
  if (!s.quay) {
    return (
      <State kind="empty" title={t('pick_counter')} action={<span className="ks-pick">{s.counters.map((c) => <Btn key={c.code} tone="primary" onClick={() => s.chooseCounter(c.code)}>{c.name}</Btn>)}</span>} />
    );
  }
  if (s.cart.phase === 'waiting') return <State kind="empty" title={t('other_window')} desc={t('other_window_hint')} />;
  if (s.cart.phase === 'loading') return <State kind="loading" />;
  const failure = s.checkout.failure?.tabId === s.tab.id ? cashierError(s.checkout.failure.error, s.tab.lines, t, f) : null;
  const quoteError = s.quote.status === 'error' ? cashierError(s.quote.error, s.tab.lines, t, f) : null;
  return (
    <>
      <SaleToolbar s={s} t={t} f={f} />
      <SaleTabs cart={s.cart} t={t} />
      <div className="ks-body">
        <section className="ks-left">
          {s.cart.saved ? null : <p className="ks-warn" role="alert">{t('not_saved')}</p>}
          <LinesTable s={s} bad={(failure ?? quoteError)?.lineKeys ?? []} t={t} f={f} />
        </section>
        <PayPanel s={s} failure={failure} quoteError={quoteError} t={t} f={f} />
      </div>
      {s.dialog === 'TM' ? <CashSheet s={s} t={t} f={f} /> : null}
      {s.dialog && s.dialog !== 'TM' ? <SplitSheet key={s.dialog} s={s} balance={balanceOf(s.dialog)} t={t} f={f} /> : null}
      <ReceiptSheet receipt={s.checkout.receipt?.receipt ?? null} sends={s.checkout.receipt?.sends ?? 1} onNext={s.checkout.nextReceipt} t={t} f={f} />
    </>
  );
}
