// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 01:01 PM Johnny Chu - Chu Hoàng Anh] L1-CA — VIEW ca bán dùng chung cho trang Ca bán và hộp trên màn bán: chưa có ca ⇒ mở ca; có ca ⇒ số liệu, đếm két, chốt; vừa chốt ⇒ kết quả, in phiếu. ADAPT open-pos@104b3075:react/src/features/shift/ShiftPage.tsx.
import { useState } from 'react';
import type { ShellT } from '@bizcity/web-shell/i18n-core';
import { dateTime } from '@bizcity/web-shell/format';
import { Btn, State } from '@bizcity/web-shell/ui-kit';
import { printBill } from '../../controller/print/print-bill';
import type { ShiftState } from '../../controller/shift/useShift';
import { useShopInfo } from '../../controller/print/shop-info'; // P5-TC
import { billShop } from '../../model/print/shop';
import type { Identity } from '../../model/sale/api';
import { cashierError } from '../../model/sale/errors';
import { abs, readMoney, showMoney, sign, type Fmt } from '../../model/sale/money';
import type { ShiftReport, ShiftSummary } from '../../model/shift/api';
import { buildSlip } from '../../model/shift/slip';
import { CloseForm } from './CloseForm';
import { StockExport } from './StockExport';

export interface ShiftViewProps { x: ShiftState; who: Identity | null; counter: string; t: ShellT; f: Fmt }

export function ShiftPanel(p: ShiftViewProps & { onOpened?: () => void }) {
  const { x, t, f } = p;
  const e = x.error ? cashierError(x.error, [], t, f) : null;
  const alert = e ? <p className="ks-warn" role="alert">{[e.title, e.hint].filter(Boolean).join('. ')}</p> : null;
  if (x.report) return <Report {...p} r={x.report} />;
  if (x.shift === undefined) {
    if (!x.loadError) return <State kind="loading" title={t('shift_loading')} />;
    const l = cashierError(x.loadError, [], t, f);
    return <State kind="error" error={{ message: t('shift_failed'), hint: l.title, code: l.code }} action={<Btn tone="primary" onClick={x.reload}>{t('retry')}</Btn>} />;
  }
  return x.shift
    ? <div className="ks-shift"><Summary s={x.shift} who={p.who} t={t} f={f} /><div className="ks-chips"><StockExport {...p} /></div><CloseForm key={x.shift.ca_id} x={x} s={x.shift} alert={alert} t={t} f={f} /></div>
    : <div className="ks-shift">{alert}<OpenForm {...p} /></div>;
}

function OpenForm({ x, onOpened, t, f }: ShiftViewProps & { onOpened?: () => void }) {
  const [text, setText] = useState('0');
  const cash = text.trim() === '' ? '0' : readMoney(text, f);
  return (
    <form className="ks-form" onSubmit={(e) => { e.preventDefault(); if (cash !== null) void x.open(cash).then((ok) => { if (ok) onOpened?.(); }); }}>
      <small>{t('shift_open_hint')}</small>
      <label>{t('shift_opening')}
        <input autoFocus inputMode="numeric" autoComplete="off" value={text} onFocus={(e) => e.target.select()} onChange={(e) => setText(e.target.value)} onBlur={() => { if (cash !== null) setText(showMoney(cash, f)); }} />
      </label>
      {cash === null ? <p role="alert" className="ks-warn">{t('bad_amount')}</p> : null}
      <div><Btn type="submit" tone="primary" disabled={x.busy || cash === null}>{t('shift_open')}</Btn></div>
    </form>
  );
}

/** Tên người mở ca chưa có trong hợp đồng ⇒ chỉ ghi được khi chính là người đang đăng nhập. */
const cashierName = (s: ShiftSummary, who: Identity | null) => (who && s.opened_by === `user:${who.userId}` ? who.userName : undefined);

export function Summary({ s, who, t, f }: { s: ShiftSummary; who: Identity | null; t: ShellT; f: Fmt }) {
  const name = cashierName(s, who);
  const stat = (id: string, label: string, value: string) => <div key={id}><dt>{label}</dt><dd data-testid={`shift-${id}`}>{value}</dd></div>;
  return (
    <>
      <p>{t('shift_opened', { time: dateTime(s.opened_at, f) })}{name ? ` · ${t('cashier')}: ${name}` : null}</p>
      <dl className="ks-stats">
        {stat('orders', t('shift_orders'), String(s.order_count))}
        {stat('revenue', t('shift_revenue'), showMoney(s.total, f))}
        {stat('opening', t('shift_opening'), showMoney(s.opening_cash, f))}
        {stat('cash', t('shift_cash_sales'), showMoney(s.cash_sales, f))}
        {stat('refunds', t('shift_refunds', { n: s.return_count }), showMoney(s.cash_refunds, f))}
        {sign(s.debt_sales) > 0 ? stat('debt', t('shift_debt', { n: s.debt_order_count }), showMoney(s.debt_sales, f)) : null}
        {sign(s.cash_debt_collected) > 0 ? stat('debt-cash', t('shift_debt_cash'), showMoney(s.cash_debt_collected, f)) : null}
        {sign(s.ship_collected ?? '0') > 0 ? stat('ship', t('shift_ship'), showMoney(s.ship_collected!, f)) : null}
        {sign(s.cash_transfer_out ?? '0') > 0 ? stat('transfer', t('shift_transfer', { n: s.cash_transfers?.length ?? 0 }), `-${showMoney(s.cash_transfer_out!, f)}`) : null}
        {stat('expected', t('shift_expected'), showMoney(s.expected_cash, f))}
      </dl>
      <ul className="ks-by-method" data-testid="shift-methods">
        {s.by_payment.map((m) => <li key={m.method}><span>{t(`method.${m.method}`)}</span><b>{showMoney(m.amount, f)}</b></li>)}
        {s.by_payment.length === 0 ? <li>{t('shift_no_order')}</li> : null}
      </ul>
      {s.debt_collected.length > 0 ? (
        <ul className="ks-by-method" data-testid="shift-debt-methods" aria-label={t('shift_debt_methods')}>
          <li><b>{t('shift_debt_methods')}</b></li>
          {s.debt_collected.map((m) => <li key={m.method}><span>{t(`method.${m.method}`)}</span><b>{showMoney(m.amount, f)}</b></li>)}
        </ul>
      ) : null}
    </>
  );
}

function Report({ x, r, who, counter, t, f }: ShiftViewProps & { r: ShiftReport }) {
  const s = sign(r.difference), shop = useShopInfo(), [unprinted, setUnprinted] = useState(false);
  const amount = showMoney(abs(r.difference), f);
  const print = () => void printBill(buildSlip(r, { ...billShop(shop, r.quay, who?.tenantName), counter, cashier: cashierName(r, who),
    warnings: x.machine.held > 0 ? [`Còn ${x.machine.held} hoá đơn đang giữ trên máy này (chưa thanh toán)`] : [] })).then(() => setUnprinted(false), () => setUnprinted(true));
  return (
    <div className="ks-shift">
      <p role="status" className="ks-shift-done" data-testid="shift-done">
        {t('shift_closed', { time: dateTime(r.closed_at, f) })} <b>{s === 0 ? t('shift_match') : t(s < 0 ? 'shift_short' : 'shift_over', { amount })}.</b>
        {r.note ? ` ${t(r.forced ? 'shift_forced' : 'shift_noted', { note: r.note })}` : null}
      </p>
      <Summary s={r} who={who} t={t} f={f} />
      {unprinted ? <p role="alert">{t('shift_print_failed')}</p> : null}
      <div className="ks-chips"><Btn onClick={print}>{t('shift_print')}</Btn><StockExport x={x} who={who} counter={counter} t={t} f={f} /><Btn tone="primary" onClick={x.done}>{t('shift_new')}</Btn></div>
    </div>
  );
}
