// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 11:55 AM Johnny Chu - Chu Hoàng Anh] L1-BILL — VIEW khung chung của các màn quầy: đầu trang (chọn quầy, chuyển màn, thu ngân) và các trạng thái trước khi có quầy (tách từ SalePage).
import type { ReactNode } from 'react';
import type { ShellT } from '@bizcity/web-shell/i18n-core';
import { SignOutButton } from '@bizcity/web-shell/auth-screen';
import { LocaleSwitch } from '@bizcity/web-shell/i18n';
import { Btn, State } from '@bizcity/web-shell/ui-kit';
import { TOKENS_CSS } from '@bizcity/web-shell/ui-kit-tokens';
import { UI_KIT_CSS } from '@bizcity/web-shell/ui-kit-css';
import { useShopInfo } from '../../controller/print/shop-info'; // P5-GD
import type { CounterState } from '../../controller/sale/useCounter';
import type { KeyedCall } from '../../model/http';
import { CUSTOMERS_HASH, EINVOICES_HASH, FUND_HASH, ORDERS_HASH, RETURNS_HASH, SALE_HASH, SHIFT_HASH, STOCK_MOVE_HASH, TRANSFER_HASH } from '../../model/route';
import { TRAINING_HASH } from '../../model/training';
import { OVERVIEW_HASH } from '../../model/report/overview';
import { REPORT_HASH } from '../../model/report/route';
import { STOCK_HASH } from '../../model/stock/route';
import { SETTINGS_HASH } from '../../model/settings/doc-code';
import { accentAt, accentCss, themeAt, themeCss } from '../../model/settings/theme';
import { QR_SETUP_HASH } from '../../model/qr-config/api';
import { ONLINE_HASH } from '../../model/online/api';
import { BANK_TXN_HASH } from '../../model/bank-txn/api';
import { cashierError } from '../../model/sale/errors';
import type { Fmt } from '../../model/sale/money';
import { CounterBell } from '../CounterBell'; // P5-NHAC
import './sale.css';

export interface CounterPageProps { call: KeyedCall; onSignedOut?: () => void }
/** Mục chuyển màn: thêm màn thì thêm một dòng (khoá, địa chỉ, khoá chữ). */
const MENU = [
  ['sale', SALE_HASH, 'title'],
  ['orders', ORDERS_HASH, 'orders'],
  ['returns', RETURNS_HASH, 'returns'],
  ['customers', CUSTOMERS_HASH, 'customer_label'],
  ['shift', SHIFT_HASH, 'shift_screen'],
  ['fund', FUND_HASH, 'fund'],
  ['transfer', TRANSFER_HASH, 'transfer'],
  ['stock', STOCK_HASH, 'stock_screen'],
  ['stock-move', STOCK_MOVE_HASH, 'ck_title'],
  ['overview', OVERVIEW_HASH, 'tq_title'],
  ['reports', REPORT_HASH, 'rp_title'],
  ['einvoices', EINVOICES_HASH, 'einvoices'],
  ['settings', SETTINGS_HASH, 'settings'],
  ['qr-config', QR_SETUP_HASH, 'qc_title'],
  ['online', ONLINE_HASH, 'ol_title'],
  ['bank-txn', BANK_TXN_HASH, 'bt_title'],
  ['training', TRAINING_HASH, 'dao_title'],
] as const;
type Screen = (typeof MENU)[number][0];
interface Props extends CounterPageProps { c: CounterState; here: Screen; lockCounter?: boolean; t: ShellT; f: Fmt; /** P5-NQ: màn không cần quầy, mở được cả khi không đứng được quầy nào; children nhận ''. */ anyCounter?: boolean; /** Hiện cả khi chưa chọn quầy. */ overlay?: ReactNode; children: (quay: string) => ReactNode }

export function CounterFrame({ c, here, lockCounter, call, onSignedOut, t, f, overlay, anyCounter, children }: Props) {
  const shop = useShopInfo(), theme = themeAt(shop, c.quay);
  const menu = MENU.filter(([key]) => key !== 'einvoices' || shop?.einvoice_issuer !== 'accounting'); // P5-HDDT-CT
  return (
    <div className="ks" data-giao-dien={theme}>
      <style>{TOKENS_CSS}{UI_KIT_CSS}{themeCss(theme)}{accentCss(accentAt(shop, c.quay))}</style>
      <header className="ks-top">
        <b>Open-Kiot</b>
        <nav aria-label={t('screens')}>{menu.map(([key, href, label]) => <a key={key} href={href} aria-current={here === key ? 'page' : undefined}>{t(label)}</a>)}</nav>
        {c.counters && c.counters.length > 0 ? (
          <label className="ks-counter">{t('counter')}
            <select value={c.quay ?? ''} disabled={lockCounter} onChange={(e) => c.chooseCounter(e.target.value)}>
              {c.quay ? null : <option value="" disabled>{t('pick_counter')}</option>}
              {c.counters.map((x) => <option key={x.code} value={x.code}>{x.name} ({x.code})</option>)}
            </select>
          </label>
        ) : null}
        <span className="ks-gap" />
        <a href="#/">{t('admin')}</a>
        {c.who ? <CounterBell call={call} /> : null}
        {c.who ? <span className="ks-who">{t('cashier')}: <b>{c.who.userName}</b></span> : null}
        <LocaleSwitch className="ks-locale" />
        {onSignedOut ? <SignOutButton call={call} onSignedOut={onSignedOut} /> : null}
      </header>
      <Gate c={c} anyCounter={anyCounter} t={t} f={f}>{children}</Gate>
      {overlay}
    </div>
  );
}

function Gate({ c, anyCounter, t, f, children }: Pick<Props, 'c' | 'anyCounter' | 't' | 'f' | 'children'>) {
  if (c.bootError) {
    const e = cashierError(c.bootError, [], t, f);
    return <State kind="error" error={{ message: e.title, hint: e.hint, code: e.code }} action={<Btn tone="primary" onClick={c.reload}>{t('retry')}</Btn>} />;
  }
  if (!c.counters) return <State kind="loading" />;
  if (anyCounter && !c.quay) return <>{children('')}</>;
  if (c.counters.length === 0) return <State kind="empty" title={t('no_counter')} desc={t('no_counter_hint')} action={<Btn onClick={c.reload}>{t('retry')}</Btn>} />;
  if (!c.quay) {
    return <State kind="empty" title={t('pick_counter')} action={<span className="ks-pick">{c.counters.map((x) => <Btn key={x.code} tone="primary" onClick={() => c.chooseCounter(x.code)}>{x.name}</Btn>)}</span>} />;
  }
  return <>{children(c.quay)}</>;
}
