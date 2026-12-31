// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2027-01-01 12:28 AM Johnny Chu - Chu Hoàng Anh] L1-GIAO-DIEN-2 — tiêu đề màn và nút việc tách khỏi khối lọc.
// [2026-12-31 10:31 PM Johnny Chu - Chu Hoàng Anh] P-OFF-DUYET-MAN — VIEW màn duyệt đơn bán lúc mất mạng: số đơn chờ, bộ lọc, bảng, sang trang. Bảng tự xếp thành thẻ ở màn hẹp (offline-review.css). ADAPT open-ketoan modules/pos/web/screens/DonMatMangChoDuyet.tsx.
import { useEffect, useState } from 'react';
import type { ShellT } from '@bizcity/web-shell/i18n-core';
import { Btn, State } from '@bizcity/web-shell/ui-kit';
import { useReviewList, useReviewPage } from '../../controller/offline-review/useReview';
import { useShopInfo } from '../../controller/print/shop-info';
import { useSaleT } from '../../i18n/sale';
import { badRange, canApprove, filterHash, filterOf, isLateHash, LATE_HASH, REVIEW_HASH, type Filter, type OfflineSale, type ReviewApi, type Status } from '../../model/offline-review/api';
import type { Identity } from '../../model/sale/api';
import { cashierError } from '../../model/sale/errors';
import type { Fmt } from '../../model/sale/money';
import { CounterFrame, type CounterPageProps } from '../sale/CounterFrame';
import { ClosedShifts } from './ClosedShifts';
import { ReviewSheet } from './ReviewSheet';
import { ReviewTable } from './ReviewTable';
import './offline-review.css';
import { PageHead } from '../shell/PageHead';

export function ReviewPage({ call, identity, hash, onSignedOut }: CounterPageProps & { identity?: Identity; hash: string }) {
  const c = useReviewPage(call, identity), { t, f } = useSaleT(), late = isLateHash(hash);
  const tab = (href: string, on: boolean, label: string) => <a className="bz-btn" href={href} aria-current={on ? 'page' : undefined}>{t(label)}</a>;
  return (
    <CounterFrame c={c} here="offline-review" call={call} onSignedOut={onSignedOut} anyCounter t={t} f={f}>
      {() => (
        <main className="ks-orders om">
          <nav className="ks-chips" aria-label={t('om_title')}>{tab(REVIEW_HASH, !late, 'om_tab_sales')}{tab(LATE_HASH, late, 'om_tab_shifts')}</nav>
          {late ? <ClosedShifts api={c.api} quay={null} t={t} f={f} /> : <List api={c.api} hash={hash} who={c.who} t={t} f={f} />}
        </main>
      )}
    </CounterFrame>
  );
}

function List({ api, hash, who, t, f }: { api: ReviewApi; hash: string; who: Identity | null; t: ShellT; f: Fmt }) {
  const flt = filterOf(hash), x = useReviewList(api, flt), shop = useShopInfo(), allowed = canApprove(who?.permissions);
  const [open, setOpen] = useState<OfflineSale | null>(null), [done, setDone] = useState<string | null>(null);
  const go = (p: Partial<Filter>) => { setDone(null); location.replace(filterHash({ ...flt, ...p })); };
  const branches = [...new Set([...(shop?.counters ?? []).map((k) => k.branch), flt.branch])].filter(Boolean).sort();
  const bad = badRange(flt), e = x.got && 'error' in x.got ? cashierError(x.got.error, [], t, f) : null, data = x.got && 'data' in x.got ? x.got.data : null;
  const plain = flt.status === 'pending' && !flt.from && !flt.to && !flt.branch && !flt.q;
  const approved = (got: OfflineSale) => { setOpen(null); setDone(got.decided_by_name && who && got.decided_by_name !== who.userName ? t('om_done_other', { no: got.sale_no, who: got.decided_by_name }) : t('om_done', { no: got.sale_no })); x.reload(); };
  return (
    <>
      <p className="om-lead"><b role="status" data-testid="om-pending" data-n={x.pending ?? undefined}>{x.pending === null ? ' ' : x.pending > 0 ? t('om_pending', { n: x.pending }) : t('om_pending_none')}</b><span>{t('om_lead')}</span></p>
      <PageHead title={t('om_title')}>
        <Btn disabled={x.busy} onClick={() => { setDone(null); x.reload(); }}>{t('om_refresh')}</Btn>
        {plain ? null : <Btn tone="ghost" onClick={() => { setDone(null); location.replace(REVIEW_HASH); }}>{t('om_clear')}</Btn>}
      </PageHead>
      <div className="ks-filters">
        <label className="bz-field">{t('om_status')}<select value={flt.status} onChange={(ev) => go({ status: ev.target.value as Status })}>{(['pending', 'approved', 'all'] as const).map((s) => <option key={s} value={s}>{t(`om_st.${s}`)}</option>)}</select></label>
        <label className="bz-field">{t('om_from')}<input type="date" value={flt.from} onChange={(ev) => go({ from: ev.target.value })} /></label>
        <label className="bz-field">{t('om_to')}<input type="date" value={flt.to} onChange={(ev) => go({ to: ev.target.value })} /></label>
        {branches.length > 1 || flt.branch ? <label className="bz-field">{t('om_branch')}<select value={flt.branch} onChange={(ev) => go({ branch: ev.target.value })}><option value="">{t('om_branch_all')}</option>{branches.map((b) => <option key={b} value={b}>{b}</option>)}</select></label> : null}
        <Search key={flt.q} q={flt.q} onSearch={(q) => go({ q })} t={t} />
      </div>
      {bad ? <p className="om-bad" role="alert">{t('om_bad_range')}</p> : null}
      {done ? <p className="om-ok" role="status" data-testid="om-done">{done}</p> : null}
      {bad ? null : e ? <State kind="error" error={{ message: t('om_failed'), hint: [e.title, e.hint].filter(Boolean).join('. '), code: e.code }} action={<Btn tone="primary" onClick={x.reload}>{t('retry')}</Btn>} />
        : !data ? <State kind="loading" title={t('om_loading')} />
        : data.items.length === 0 ? <State kind="empty" title={t(plain ? 'om_none' : 'om_none_match')} desc={plain ? t('om_none_hint') : undefined} />
        : <ReviewTable rows={data.items} allowed={allowed} onOpen={(o) => { setDone(null); setOpen(o); }} t={t} f={f} />}
      {x.page > 1 || x.hasNext ? <nav className="om-pages" aria-label={t('om_pages')}><Btn size="sm" disabled={x.busy || x.page === 1} onClick={x.back}>{t('om_prev')}</Btn><span>{t('om_page', { n: x.page })}</span><Btn size="sm" disabled={x.busy || !x.hasNext} onClick={x.next}>{t('om_next')}</Btn></nav> : null}
      {open ? <ReviewSheet key={open.sale_id} api={api} x={open} allowed={allowed} onDone={approved} onClose={(changed) => { setOpen(null); if (changed) x.reload(); }} t={t} f={f} /> : null}
    </>
  );
}

function Search({ q, onSearch, t }: { q: string; onSearch: (q: string) => void; t: ShellT }) {
  const [text, setText] = useState(q);
  useEffect(() => setText(q), [q]);
  return (
    <form className="om-search" role="search" onSubmit={(ev) => { ev.preventDefault(); onSearch(text.trim()); }}>
      <label className="bz-field">{t('om_search')}<input type="search" value={text} maxLength={100} placeholder={t('om_search_hint')} onChange={(ev) => setText(ev.target.value)} /></label>
      <Btn type="submit" tone="primary">{t('om_find')}</Btn>
    </form>
  );
}
