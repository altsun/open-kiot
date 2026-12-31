// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2027-01-01 12:28 AM Johnny Chu - Chu Hoàng Anh] L1-GIAO-DIEN-2 — tiêu đề màn và nút việc tách khỏi khối lọc.
// [2026-12-27 08:27 PM Johnny Chu - Chu Hoàng Anh] L1-TRA-CUU — VIEW màn Tra cứu lịch sử toàn quốc: khách nào, mua ở chi nhánh nào, đơn nào; bấm đơn xem chi tiết, Bán tiếp. ADAPT open-pos@104b3075:react/src/features/customers/CustomerLookupPage.tsx.
import type { ShellT } from '@bizcity/web-shell/i18n-core';
import { dateTime } from '@bizcity/web-shell/format';
import { DataGrid, DataGridStyles, type Column } from '@bizcity/web-shell/data-grid';
import { FilterKitStyles } from '@bizcity/web-shell/filter-kit';
import { Btn, State } from '@bizcity/web-shell/ui-kit';
import { MATCH_MAX, useLookup, type LookupState } from '../../controller/customers/useLookup';
import { useSaleT } from '../../i18n/sale';
import type { Lookup, LookupOrder } from '../../model/customers/lookup';
import { stateOf } from '../../model/orders/api';
import { orderHash, sellToHash } from '../../model/route';
import type { Identity } from '../../model/sale/api';
import { cashierError } from '../../model/sale/errors';
import { showMoney, showQty, type Fmt } from '../../model/sale/money';
import { CounterFrame, type CounterPageProps } from '../sale/CounterFrame';
import { PageHead } from '../shell/PageHead';

type P = { x: LookupState; t: ShellT; f: Fmt };
const shopName = (code: string, t: ShellT) => code || t('fund_branch_none');

export function LookupPage({ call, identity, onSignedOut }: CounterPageProps & { identity?: Identity }) {
  const x = useLookup(call, identity), { t, f } = useSaleT(), r = x.result;
  return (
    <CounterFrame c={x} here="lookup" call={call} onSignedOut={onSignedOut} t={t} f={f}>
      {() => (
        <main className="ks-orders">
          <DataGridStyles /><FilterKitStyles />
          <PageHead title={t('tc_title')} /><p className="ks-lead">{t('tc_note')}</p>
          <form className="ks-filters" onSubmit={(e) => { e.preventDefault(); void x.search(); }}>
            <label className="bz-field">{t('tc_label')}<input type="search" autoFocus autoComplete="off" value={x.text} placeholder={t('tc_ph')} onChange={(e) => x.setText(e.target.value)} /></label>
            <Btn type="submit" tone="primary" disabled={x.busy}>{t(x.busy ? 'tc_going' : 'tc_go')}</Btn>
            <Btn onClick={x.clear}>{t('tc_clear')}</Btn>
          </form>
          {r && 'said' in r ? <p className="ks-warn" role="status">{t(r.said.key, { q: r.said.q ?? '' })}</p> : null}
          {r && 'error' in r ? <Failed error={r.error} title="tc_failed" retry={() => void x.search()} t={t} f={f} /> : null}
          {r && 'customers' in r && r.customers.length > 1 ? (
            <div className="ks-chips" role="group" aria-label={t('tc_match_group')}><span>{t(r.customers.length < MATCH_MAX ? 'tc_matches' : 'c_cut', { n: r.customers.length })}</span>
              {r.customers.map((c) => <Btn key={c.code} size="sm" aria-pressed={c.code === x.at?.code} onClick={() => x.pick(c.code)}>{c.name} · {c.phone || c.code}</Btn>)}</div>
          ) : null}
          {x.at ? x.card ? <Found x={x} card={x.card} t={t} f={f} /> : x.got && 'error' in x.got ? <Failed error={x.got.error} title="tc_orders_failed" retry={x.retry} t={t} f={f} /> : <State kind="loading" /> : null}
        </main>
      )}
    </CounterFrame>
  );
}

function Failed({ error, title, retry, t, f }: Omit<P, 'x'> & { error: unknown; title: string; retry: () => void }) {
  const e = cashierError(error, [], t, f);
  return <State kind="error" error={{ message: t(title), hint: e.title, code: e.code }} action={<Btn tone="primary" onClick={retry}>{t('retry')}</Btn>} />;
}

function Found({ x, card, t, f }: P & { card: Lookup }) {
  const c = card.customer, at = x.at!, shop = at.branch;
  const cell = (label: string, value: string, id?: string) => <div key={label}><dt>{label}</dt><dd data-testid={id}>{value || '-'}</dd></div>;
  const one = (branch: string | undefined, name: string, n: number, total: string, last?: string) => (
    <Btn key={branch ?? '*'} aria-pressed={shop === branch} onClick={() => x.pickBranch(branch)}><b>{name}</b><span>{[t('tc_shop_meta', { n, total: showMoney(total, f) }), last && dateTime(last, f)].filter(Boolean).join(' · ')}</span></Btn>
  );
  return (
    <>
      <section className="ks-history" aria-label={t('tc_card', { name: c.name })}>
        <header><h2 className="ks-h1">{c.name}</h2><span>{c.phone}</span>
          {c.phone ? <Btn tone="primary" title={t('next_sale_hint')} onClick={() => { location.hash = sellToHash(c.code); }}>{t('next_sale')}</Btn> : null}</header>
        <dl className="ks-stats">{[cell(t('c_address'), c.address), cell(t('c_email'), c.email), cell(t('cb_tax'), c.tax_code), cell(t('tc_shops_n'), String(card.branches.length), 'tc-shops'), cell(t('shift_orders'), String(card.orders), 'tc-orders'),
          cell(t('tc_total'), showMoney(card.sum_total, f), 'tc-total'), cell(t('c_last'), card.last_order_at ? dateTime(card.last_order_at, f) : '', 'tc-last')]}</dl>
      </section>
      <div className="ks-lookup">
        <section aria-label={t('tc_shops')}><h2 className="ks-h1">{t('tc_shops')}</h2>
          {one(undefined, t('tc_all'), card.orders, card.sum_total)}
          {card.branches.map((b) => one(b.chi_nhanh, shopName(b.chi_nhanh, t), b.orders, b.total, b.last_order_at))}
        </section>
        <section aria-label={t('tc_orders')}><h2 className="ks-h1">{shop === undefined ? t('tc_orders') : t('tc_orders_at', { shop: shopName(shop, t) })}</h2><Orders x={x} t={t} f={f} /></section>
      </div>
    </>
  );
}

function Orders({ x, t, f }: P) {
  const got = x.got;
  if (!got) return <State kind="loading" />;
  if ('error' in got) return <Failed error={got.error} title="tc_orders_failed" retry={x.retry} t={t} f={f} />;
  const { items, page, pages } = got.data;
  if (items.length === 0) return <State kind="empty" title={t('c_no_order')} />;
  const columns: Column<LookupOrder>[] = [
    { key: 'chi_nhanh', header: t('tc_shop'), width: 120, value: (r) => shopName(r.chi_nhanh, t) },
    { key: 'sale_no', header: t('tc_no'), type: 'code', width: 220, render: (r) => <>{r.sale_no}{r.bill_z ? <small title={t('tc_z')}> +Z</small> : null}{r.sale_status === 'completed' ? null : <small> ({t(`state.${stateOf(r)}`)})</small>}</> },
    { key: 'created_at', header: t('tc_date'), width: 140, value: (r) => dateTime(r.created_at, f) },
    { key: 'items', header: t('tc_items'), type: 'number', width: 80, value: (r) => Number(r.items), render: (r) => showQty(r.items, f) },
    { key: 'total', header: t('tc_amount'), type: 'money', width: 120, value: (r) => Number(r.total), render: (r) => showMoney(r.total, f) },
  ];
  return (
    <>
      <p>{t('tc_click')}</p>
      <DataGrid rows={items} columns={columns} rowKey={(r) => r.sale_id} storageKey="kiot.tra-cuu" format={f} onRowClick={(r) => { location.hash = orderHash(r.sale_id); }} />
      {pages > 1 ? <div className="ks-chips"><Btn size="sm" disabled={page <= 1} onClick={() => x.toPage(page - 1)}>{t('c_newer')}</Btn><span>{t('c_page', { n: page, of: pages })}</span><Btn size="sm" disabled={page >= pages} onClick={() => x.toPage(page + 1)}>{t('c_older')}</Btn></div> : null}
    </>
  );
}
