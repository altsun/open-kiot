// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2027-01-01 12:28 AM Johnny Chu - Chu Hoàng Anh] L1-GIAO-DIEN-2 — tiêu đề màn và nút việc tách khỏi khối lọc.
// [2026-12-27 11:49 PM Johnny Chu - Chu Hoàng Anh] L2-ONLINE-MAN — VIEW màn Đơn online: danh sách của cửa hàng, chín bộ lọc, tìm, số việc, một nút chính mỗi dòng. ADAPT open-pos react/src/features/online/OnlineOrdersPage.tsx.
import { useState } from 'react';
import type { ShellT } from '@bizcity/web-shell/i18n-core';
import { Btn, State } from '@bizcity/web-shell/ui-kit';
import { onlineStep } from '@open-kiot/retail-kernel';
import { missingSkus } from '../../model/online/form';
import { onlineBillHash } from '../../model/route';
import { useEstimates, useOnlineList, useOnlinePage, useOnlineWrite } from '../../controller/online/useOnline';
import { useSaleT } from '../../i18n/sale';
import { FILTERS, onlineFilterOf, type Filter, type OnlineApi, type OnlineDetail, type OnlineOrder } from '../../model/online/api';
import { shortTime, sourceText } from '../../model/online/text';
import type { Identity, SaleApi } from '../../model/sale/api';
import { cashierError } from '../../model/sale/errors';
import { showQty, type Fmt } from '../../model/sale/money';
import { CounterFrame, type CounterPageProps } from '../sale/CounterFrame';
import { BomSheet, WaitingSheet } from './Lists';
import { Detail } from './Detail';
import { FormSheet } from './FormSheet';
import { Bom, EstimateCell, Status, stepLabel } from './parts';
import './online.css';
import { PageHead } from '../shell/PageHead';

export function OnlinePage({ call, identity, hash, onSignedOut }: CounterPageProps & { identity?: Identity; hash: string }) {
  const x = useOnlinePage(call, identity), { t, f } = useSaleT();
  return <CounterFrame c={x} here="online" call={call} onSignedOut={onSignedOut} t={t} f={f}>{(quay) => <List key={quay} api={x.api} sale={x.sale} quay={quay} first={onlineFilterOf(hash)} canDispatch={x.canDispatch} t={t} f={f} />}</CounterFrame>;
}
type Open = { id: string } | { create: true } | { bom: true } | { waiting: true } | null;

function List({ api, sale, quay, first, canDispatch, t, f }: { api: OnlineApi; sale: SaleApi; quay: string; first: Filter; canDispatch: boolean; t: ShellT; f: Fmt }) {
  const x = useOnlineList(api, quay, first), price = useEstimates(sale, quay), [open, setOpen] = useState<Open>(null), [said, setSaid] = useState(''), [lost, setLost] = useState('');
  const w = useOnlineWrite(api, (d) => { setSaid(t('ol_now', { code: d.code, status: t(`ol_s.${d.status}`) })); x.again(); });
  const c = x.data?.counts, e = x.error && !x.data ? cashierError(x.error, [], t, f) : null, bad = w.error ? cashierError(w.error, [], t, f) : null;
  const made = (d: OnlineDetail) => { setSaid([t('ol_created', { code: d.code }), d.bom_count > 0 ? t('ol_bom_warn', { phone: d.phone, n: d.bom_count }) : ''].filter(Boolean).join(' ')); setOpen(null); x.again(); };
  /** Hoá đơn điền sẵn mở ở màn bán; thu tiền xong đơn mới hoàn tất. */
  const complete = (o: OnlineOrder) => {
    const none = o.lines.every((l) => !l.item_id);
    setOpen(null); setLost(none ? t('ol_none_sellable', { code: o.code, skus: missingSkus(o).join(', ') }) : '');
    if (!none) location.hash = onlineBillHash(o.id);
  };
  return (
    <main className="ks-orders ol">
      <PageHead title={t('ol_title')}>
        <Btn disabled={x.busy} onClick={x.again}>{t('o_refresh')}</Btn>
        <Btn onClick={() => setOpen({ bom: true })}>{t('ol_bom_list')}</Btn>
        {canDispatch ? <Btn onClick={() => setOpen({ waiting: true })}>{t('ol_waiting')}</Btn> : null}
        <Btn tone="primary" onClick={() => setOpen({ create: true })}>{t('ol_create')}</Btn>
      </PageHead>
      <div className="ks-filters">
        <label className="bz-field">{t('ol_filter')}<select value={x.filter} onChange={(ev) => x.setFilter(ev.target.value as Filter)}>{FILTERS.map((k) => <option key={k} value={k}>{t(`ol_flt.${k}`)}</option>)}</select></label>
        <label className="bz-field">{t('ol_find')}<input type="search" autoComplete="off" value={x.text} placeholder={t('ol_find_ph')} onChange={(ev) => x.setText(ev.target.value)} /></label>
      </div>
      {c ? <p className="ol-counts" data-testid="ol-counts"><span>{t('ol_counts', { new: c.new, confirmed: c.confirmed, shipping: c.shipping })}</span>
        {c.requests > 0 ? <b data-warn>{t('ol_n_requests', { n: c.requests })}</b> : null}{c.complaints > 0 ? <b data-bad>{t('ol_n_complaints', { n: c.complaints })}</b> : null}
        {c.feedback > 0 ? <Btn size="sm" onClick={() => x.setFilter('feedback')}>{t('ol_n_feedback', { n: c.feedback })}</Btn> : null}</p> : null}
      {x.news ? <p className="ol-news" role="status">{t('ol_news')} <Btn size="sm" tone="primary" onClick={() => x.setFilter('feedback')}>{t('ol_see')}</Btn></p> : null}
      {said ? <p role="status" className="ol-said">{said}</p> : null}
      {lost ? <p role="alert" className="ks-err">{lost}</p> : null}
      {bad ? <p role="alert" className="ks-err">{[bad.title, bad.hint].filter(Boolean).join('. ')}</p> : null}
      {e ? <State kind="error" error={{ message: t('ol_failed'), hint: [e.title, e.hint].filter(Boolean).join('. '), code: e.code }} action={<Btn tone="primary" onClick={x.again}>{t('retry')}</Btn>} />
        : !x.data ? <State kind="loading" /> : !x.data.rows.length ? <State kind="empty" title={t('ol_empty')} />
          : <Table rows={x.data.rows} busy={w.busy} price={price} onOpen={(id) => setOpen({ id })} onStep={(o, to) => void w.run('move', { id: o.id, to })} onComplete={complete} t={t} f={f} />}
      {open && 'id' in open ? <Detail key={open.id} api={api} sale={sale} quay={quay} id={open.id} price={price} onClose={() => setOpen(null)} onChanged={x.again} onComplete={complete} t={t} f={f} /> : null}
      {open && 'create' in open ? <FormSheet api={api} sale={sale} quay={quay} onDone={made} onClose={() => setOpen(null)} t={t} f={f} /> : null}
      {open && 'bom' in open ? <BomSheet api={api} onClose={() => setOpen(null)} t={t} f={f} /> : null}
      {open && 'waiting' in open ? <WaitingSheet api={api} onClose={() => setOpen(null)} onChanged={x.again} t={t} f={f} /> : null}
    </main>
  );
}

const COLS = ['code', 'at', 'source', 'customer', 'address', 'goods', 'estimate', 'status', 'act'] as const;
function Table({ rows, busy, price, onOpen, onStep, onComplete, t, f }: { rows: readonly OnlineOrder[]; busy: boolean; price: ReturnType<typeof useEstimates>; onOpen: (id: string) => void; onStep: (o: OnlineOrder, to: 'confirmed' | 'shipping') => void; onComplete: (o: OnlineOrder) => void; t: ShellT; f: Fmt }) {
  return (
    <div className="ol-wrap"><table className="bz-table">
      <thead><tr>{COLS.map((k) => <th key={k} data-num={k === 'estimate' || undefined}>{t(`ol_c.${k}`)}</th>)}</tr></thead>
      <tbody>{rows.map((o) => {
        const { primary } = onlineStep(o);
        return (
          <tr key={o.id} data-testid={`ol-${o.code}`} onDoubleClick={(ev) => { if (!(ev.target as HTMLElement).closest('button')) onOpen(o.id); }}>
            <td><button type="button" className="ol-link" onClick={() => onOpen(o.id)}>{o.code}</button></td>
            <td>{shortTime(o.created_at)}</td><td>{sourceText(o, t)}</td>
            <td>{o.customer_name || '—'} <Bom n={o.bom_count} t={t} /><small>{o.phone}</small></td>
            <td title={o.note || undefined}>{o.address || t('ol_pickup')}</td>
            <td>{o.lines.map((l) => `${l.name || l.sku} × ${showQty(l.qty, f)}${l.unit ? ` ${l.unit}` : ''}`).join('; ')}</td>
            <td data-num><EstimateCell p={price(o)} t={t} f={f} /></td>
            <td><Status o={o} t={t} /></td>
            <td className="ol-act">{primary ? <Btn size="sm" tone="primary" disabled={busy} onClick={() => primary === 'complete' ? onComplete(o) : onStep(o, primary === 'ship' ? 'shipping' : 'confirmed')}>{t(stepLabel(primary, o, false))}</Btn> : null}
              <Btn size="sm" onClick={() => onOpen(o.id)}>{t('ol_detail')}</Btn></td>
          </tr>
        );
      })}</tbody>
    </table></div>
  );
}
