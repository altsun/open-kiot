// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2027-01-01 12:29 AM Johnny Chu - Chu Hoàng Anh] L1-GIAO-DIEN-2 — tiền và ô Tổng đứng trên, Khuyến mãi rồi Thanh toán ở dưới; mở khối khuyến mãi thì cột tiền cao hết khung.
// [2026-12-27 11:17 AM Johnny Chu - Chu Hoàng Anh] P3-2 — VIEW khung thanh toán: tổng của máy chủ, một nút Thanh toán, dải "chưa rõ đơn đã tạo hay chưa" + Gửi lại, lỗi cho thu ngân. ADAPT open-pos@104b3075:react/src/features/sale/parts/{SalePaymentSummary,SaleBanners}.tsx.
import { useState, type ReactNode } from 'react';
import type { ShellT } from '@bizcity/web-shell/i18n-core';
import { date } from '@bizcity/web-shell/format';
import { Btn, Confirm } from '@bizcity/web-shell/ui-kit';
import type { Sale } from '../../controller/sale/useSale';
import { needsServer } from '../../model/offline/offline-api';
import { isExpired } from '../../model/sale/attempt';
import { addTab } from '../../model/sale/cart';
import { dueOf, tooLow } from '../../model/sale/exchange';
import type { CashierError } from '../../model/sale/errors';
import { minus, showMoney, showQty, sum, sign, type Fmt } from '../../model/sale/money';
import { PointsPanel, RedeemProblems } from './PointsPanel';
import { PromoPanel } from './PromoPanel';
import { VoucherLines, VoucherPanel } from './VoucherPanel';
import { MoneySummary, ShipField } from './SummaryParts';

interface Props { s: Sale; failure: CashierError | null; quoteError: CashierError | null; t: ShellT; f: Fmt }

export function PayPanel({ s, failure, quoteError, t, f }: Props) {
  const { quote, tab, checkout } = s;
  const empty = quote.status === 'empty';
  const priced = quote.status === 'ok' ? quote.quote : quote.status === 'loading' ? quote.last : undefined, totals = priced?.totals;
  const all = tab.attempt?.body.expected_total ?? totals?.total;
  /** Voucher hãng trả thay một phần; đơn đổi thì khách chỉ trả phần chênh. */
  const brandPaid = tab.attempt ? tab.attempt.brandPaid ?? '0' : s.voucherQuote?.brand_paid ?? '0', left = all === undefined ? undefined : minus(all, brandPaid);
  const due = tab.exchange && left !== undefined ? (tooLow(left, tab.exchange) ? '0' : dueOf(left, tab.exchange)) : left;
  const ship = tab.attempt ? tab.attempt.body.ship_collect ?? '0' : s.ship, pays = due !== undefined && sign(ship) > 0 ? sum([due, ship]) : due;
  const show = (v: string | undefined) => showMoney(empty ? '0' : v ?? null, f) || (quote.status === 'error' ? '—' : '…');
  const why = s.payBlocked ? t(`blocked_${s.payBlocked}`, { min: showMoney(s.minTotal, f) }) : undefined;
  return (
    <aside className="ks-pay" data-wide={(s.promo.panel && !empty) || undefined} aria-label={t('pay')}>
      {tab.attempt ? <Pending s={s} t={t} f={f} /> : null}
      {failure && !(tab.attempt && failure.code === 'NETWORK_ERROR') ? <Problem e={failure} /> : quoteError ? <Problem e={quoteError} action={<Btn size="sm" onClick={s.requote}>{t('retry')}</Btn>} /> : null}
      <OtherTab s={s} t={t} />
      <ShipField s={s} t={t} f={f} />
      <MoneySummary s={s} quote={empty ? undefined : priced} due={show(pays)} part={sign(brandPaid) > 0 || sign(ship) > 0} show={show} stale={quote.status === 'loading'} t={t} />
      <VoucherLines s={s} t={t} f={f} />
      {tab.exchange ? (
        <div className="ks-swap" data-testid="exchange-money">
          <p><span>{t('exchange_back', { no: tab.exchange.part.sale_no })}</span><b>−{showMoney(tab.exchange.credit, f)}</b></p>
          {tab.exchange.goods?.map((g, i) => <small key={i}>{g.name} · {showQty(g.qty, f)} {g.unit} · {t(g.condition === 'bad' ? 'ra_bad' : 'ra_good')}</small>)}
          {tab.exchange.part.approval_id ? <small data-testid="exchange-approved">{t('exchange_approved')}</small> : null}
          <p><span>{t('exchange_new')}</span><b>{show(all)}</b></p>
          {!tab.attempt && tooLow(empty ? '0' : left ?? tab.exchange.credit, tab.exchange) ? <small className="ks-warn" role="status">{t('exchange_low')}</small> : null}
        </div>
      ) : null}
      {s.sourceGone && s.source ? <p className="ks-warn" role="alert">{t('source_gone', { name: s.sourceGone, to: s.sources.find((x) => x.code === s.source)?.name ?? s.source })}</p> : null}
      {s.untaxed.size > 0 ? <p className="ks-warn" role="status">{t('untaxed_n', { n: s.untaxed.size })}</p> : null}
      <Btn aria-expanded={s.promo.panel} disabled={empty} title={empty ? t('promo_need_lines') : undefined} onClick={s.promo.togglePanel}>{t('promo_button', { n: s.promo.count })}</Btn>
      {s.promo.panel && !empty ? <><PointsPanel s={s} t={t} f={f} /><VoucherPanel key={tab.id} s={s} t={t} f={f} /><PromoPanel s={s} t={t} f={f} /></> : <RedeemProblems s={s} t={t} f={f} />}
      <NeedCustomer s={s} t={t} />
      <Btn tone="primary" className="ks-submit" disabled={s.payBlocked !== null && s.payBlocked !== 'shift_none'} title={why} onClick={s.pay}>{t('pay')}</Btn>
      <small className="ks-why" role="status">{checkout.sending[tab.id] ? '' : why ?? ''}</small>
    </aside>
  );
}

/** Chương trình đang áp đòi thông tin khách: nêu ô thiếu, bấm là tới đúng chỗ bổ sung. */
function NeedCustomer({ s, t }: { s: Sale; t: ShellT }) {
  const { items, how, fix } = s.need;
  if (!items.length || s.tab.attempt) return null;
  return (
    <div className="ks-problem" role="alert" data-testid="need-customer"><b>{t('need_title')}</b>
      {items.map((x) => <p key={x.id}>{t('need_of', { name: x.name, fields: x.fields.map((k) => t(`need_f_${k}`)).join(', ') })}</p>)}
      {how === 'off' ? <p>{t('need_off')}</p> : <><p>{t(`need_${how}_hint`)}</p><Btn size="sm" disabled={s.care.opening} onClick={fix}>{t(`need_${how}`)}</Btn></>}
    </div>
  );
}

function Problem({ e, action }: { e: CashierError; action?: ReactNode }) {
  return <div className="ks-problem" role="alert"><b>{e.title}</b>{e.hint ? <p>{e.hint}</p> : null}<code>{e.code}</code>{action}</div>;
}

/** Đơn đã gửi mà chưa có trả lời dứt khoát. */
function Pending({ s, t, f }: { s: Sale; t: ShellT; f: Fmt }) {
  const [asking, setAsking] = useState(false);
  const a = s.tab.attempt!;
  const turn = s.checkout.sending[s.tab.id];
  if (turn) return <div className="ks-pending" role="status"><b>{turn > 1 ? t('sending_try', { n: turn }) : t('sending')}</b></div>;
  const expired = isExpired(a, Date.now()), { net } = s;
  /** Chốt được trên máy, cùng khoá đã gửi. */
  const local = !expired && net.allowed && net.ready && a.shown !== undefined && !a.exchange && !needsServer(a.body);
  return (
    <div className="ks-pending" data-unsure role="alert">
      <b>{t(expired ? 'expired' : 'unsure')}</b>
      <p>{expired ? t('expired_hint', { total: showMoney(a.body.expected_total, f), date: date(new Date(a.startedAt), f) }) : t(local && net.active ? 'off_sell_hint' : 'unsure_hint')}</p>
      <span>
        {expired ? <Btn tone="danger" onClick={() => setAsking(true)}>{t('drop')}</Btn> : local && net.active ? null : <Btn tone="primary" onClick={() => void s.checkout.resend(s.tab.id)}>{t('resend')}</Btn>}
        {local ? <Btn tone={net.active ? 'primary' : undefined} onClick={() => { net.engine.trip(); void s.checkout.resend(s.tab.id); }}>{t('off_sell')}</Btn> : null}
        <Btn onClick={() => s.cart.apply((c, e) => addTab(c, e))}>{t('open_other')}</Btn>
      </span>
      <Confirm open={asking} title={t('drop')} consequence={t('drop_text')} confirmLabel={t('drop')} onCancel={() => setAsking(false)} onConfirm={() => { setAsking(false); s.checkout.drop(s.tab.id); }} />
    </div>
  );
}

/** Hoá đơn khác có đơn chưa rõ hoặc bị từ chối: nhắc để không quên. */
function OtherTab({ s, t }: { s: Sale; t: ShellT }) {
  const other = s.cart.state.tabs.filter((x) => x.id !== s.tab.id && (x.id === s.checkout.failure?.tabId || (x.attempt && !s.checkout.sending[x.id])));
  return <>{other.map((x) => <p key={x.id} className="ks-warn">{t('tab', { no: x.no })}: {t(x.attempt ? 'unsure' : 'err.OTHER')}</p>)}</>;
}
