// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2027-01-01 12:28 AM Johnny Chu - Chu Hoàng Anh] L1-GIAO-DIEN-2 — tiêu đề màn và nút việc tách khỏi khối lọc.
// [2026-12-27 08:42 PM Johnny Chu - Chu Hoàng Anh] L4-TQ — VIEW màn Tổng quan (Thống kê bán hàng) của chi nhánh. PORT open-pos@104b3075:react/src/features/overview/OverviewPage.tsx trên web-shell; bảng sản phẩm dùng chung bảng của nhóm Báo cáo.
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { FilterKitStyles } from '@bizcity/web-shell/filter-kit';
import { Btn, State } from '@bizcity/web-shell/ui-kit';
import { REPORT_MAX_DAYS, reportRangeProblem } from '@open-kiot/retail-kernel';
import { useReports, type ReportsView } from '../../controller/report/useReport';
import { useFresh } from '../../controller/useFresh';
import { useSaleT } from '../../i18n/sale';
import { branchesToPick } from '../../model/fund/rules';
import { vnDay } from '../../model/report/columns';
import { filterRows, gridSheet, show, type Words } from '../../model/report/grid';
import { channelRows, COMPARES, compareRange, hourLabel, hours24, overviewHash, overviewOf, paymentRows, peakHour, salesRows, TOP_COLS, topGrid, type ChannelRow, type Compare, type HourBar, type MoneyRow, type Overview, type OverviewQuery } from '../../model/report/overview';
import type { Identity } from '../../model/sale/api';
import { sign } from '../../model/sale/money';
import type { Filters } from '../../model/stock/rows';
import { fileStamp, sheetFile } from '../../model/stock/sheet';
import { BranchPick, BranchSelect } from '../fund/FundPage';
import { saveFile } from '../save-file';
import { CounterFrame, type CounterPageProps } from '../sale/CounterFrame';
import { Stale, vnToday, Waiting } from '../stock/parts';
import '../stock/stock.css';
import { RangePick } from './ReportFilters';
import { ReportGrid } from './ReportGrid';
import './report.css';
import { PageHead } from '../shell/PageHead';

export function OverviewPage({ call, identity, hash, onSignedOut }: CounterPageProps & { identity?: Identity; hash: string }) {
  const v = useReports(call, identity), w = useSaleT(), { t, f } = w;
  return <CounterFrame c={v} here="overview" call={call} onSignedOut={onSignedOut} t={t} f={f}>{() => <main className="ks-orders st bc-overview"><FilterKitStyles /><Body v={v} x={overviewOf(hash, vnToday())} w={w} /></main>}</CounterFrame>;
}
function Body({ v, x, w }: { v: ReportsView; x: OverviewQuery; w: Words }) {
  const { t, f } = w, { learn } = v, problem = reportRangeProblem(x.from, x.to), before = problem ? null : compareRange(x), key = (r: { from: string; to: string } | null) => (r ? JSON.stringify(['tong-quan', v.branch, r.from, r.to]) : null);
  const now = useFresh<Overview>(key(problem ? null : x), () => v.api.overview(v.branch, x)), was = useFresh<Overview>(key(before), () => v.api.overview(v.branch, before!));
  useEffect(() => { if (now.error) learn(now.error); }, [now.error, learn]);
  if (now.error && branchesToPick(now.error)) return <BranchPick v={v} t={t} />;
  const set = (p: Partial<OverviewQuery>) => location.replace(overviewHash({ ...x, ...p })), d = now.data, busy = now.busy || was.busy;
  return (
    <>
      <PageHead title={t('tq_title')}><Btn disabled={problem !== null || busy} onClick={() => { now.again(); was.again(); }}>{t(busy ? 'o_refreshing' : 'o_refresh')}</Btn></PageHead>
      <div className="ks-filters"><BranchSelect v={v} t={t} /><RangePick value={x} onChange={set} quick w={w} /></div>
      {problem ? <p className="ks-warn" role="alert">{t(`rp_${problem.code}`, problem.code === 'RANGE_TOO_LONG' ? { days: problem.days, max: REPORT_MAX_DAYS } : undefined)}</p> : !d ? <Waiting error={now.error} title="tq_failed" retry={now.again} t={t} f={f} /> : (
        <>
          <Stale error={now.error} t={t} f={f} />
          <dl className="bc-stats">{([['tq_orders', show('qty', String(d.orders), f)], ['tq_promo', show('money', d.promo, f)], ['tq_tax', show('money', d.tax, f)], ['tq_return_docs', show('qty', String(d.returns.count), f)]] as const).map(([k, s]) => <div key={k} className="ks-card"><dt>{t(k)}</dt><dd>{s}</dd></div>)}</dl>
          <div className="bc-two"><MoneyTable title="tq_sales" rows={salesRows(d, w)} w={w} /><MoneyTable title="tq_payments" rows={paymentRows(d, w)} w={w} /></div>
          <Hours bars={hours24(d.by_hour)} w={w} />
          <div className="bc-two"><Channels d={d} was={was.data} failed={was.error !== null} x={x} set={(so) => set({ so })} w={w} /><Promos d={d} w={w} /></div>
          <Products d={d} x={x} w={w} />
        </>
      )}
    </>
  );
}
const Card = ({ title, more, children }: { title: string; more?: ReactNode; children: ReactNode }) => <section className="ks-card" aria-label={title}><h2>{title}{more ? <> {more}</> : null}</h2>{children}</section>;
function MoneyTable({ title, rows, w: { t, f } }: { title: string; rows: MoneyRow[]; w: Words }) {
  return <Card title={t(title)}><table className="bc-money"><tbody>{rows.map((r) => <tr key={r.key} data-tone={r.tone}><th scope="row">{r.label}</th><td className="ks-num">{r.tone === 'minus' && sign(r.value) > 0 ? '−' : ''}{show('money', r.value, f)}</td></tr>)}</tbody></table></Card>;
}
/** Một dãy cột nên không cần chú giải; số đơn của mỗi giờ và tiền của giờ đang trỏ đều có chữ. */
function Hours({ bars, w: { t, f } }: { bars: HourBar[]; w: Words }) {
  const [at, setAt] = useState<number | null>(null), peak = peakHour(bars), on = at === null ? null : bars[at]!, say = (b: HourBar) => t('tq_hour_says', { hour: hourLabel(b.hour), n: show('qty', String(b.orders), f), total: show('money', b.total, f) });
  return (
    <Card title={t('tq_hours')} more={<small>{t('tq_peak')}: <b>{peak ? t('tq_peak_says', { hour: hourLabel(peak.hour), n: show('qty', String(peak.orders), f) }) : t('tq_peak_none')}</b></small>}>
      {!peak ? <p className="ks-none">{t('tq_no_orders')}</p> : (
        <><p className="bc-hour-says" aria-live="polite">{on ? say(on) : t('tq_hour_hint')}</p>
          <ol className="bc-hours" aria-label={t('tq_hours_list')} onMouseLeave={() => setAt(null)}>{bars.map((b) => (
            <li key={b.hour} tabIndex={0} aria-label={say(b)} data-dim={(at !== null && at !== b.hour) || undefined} onMouseEnter={() => setAt(b.hour)} onFocus={() => setAt(b.hour)} onBlur={() => setAt(null)}><span>{b.orders || ''}</span><i style={{ height: `${(b.orders / peak.orders) * 120}px` }} /><span>{t('tq_h', { h: b.hour })}</span></li>
          ))}</ol></>
      )}
    </Card>
  );
}
function Channels({ d, was, failed, x, set, w }: { d: Overview; was: Overview | null; failed: boolean; x: OverviewQuery; set: (c: Compare) => void; w: Words }) {
  const { t, f } = w, rows = useMemo(() => channelRows(d, was), [d, was]), prev = compareRange(x), max = Math.max(0, ...rows.map((r) => Number(r.net)));
  return (
    <Card title={t('tq_channels')} more={<label className="bz-field">{t('tq_against')}<select value={x.so} onChange={(e) => set(e.target.value as Compare)}>{COMPARES.map((k) => <option key={k} value={k}>{t(`tq_so_${k}`)}</option>)}</select></label>}>
      <small>{t('tq_channels_hint', { from: vnDay(prev.from), to: vnDay(prev.to) })}</small>{failed ? <p className="ks-warn" role="alert">{t('tq_prev_failed')}</p> : null}
      {rows.length === 0 ? <p className="ks-none">{t('tq_none')}</p> : <ul className="bc-channels">{rows.map((r) => (
        <li key={r.code}><p><span>{r.name}</span><b>{show('money', r.net, f)}{r.share === null ? '' : ` · ${pct(r.share, w)}`}</b></p><i style={{ width: `${max ? Math.max(0, Number(r.net) / max) * 100 : 0}%` }} />
          <p><small>{t('tq_channel_says', { n: show('qty', String(r.orders), f), avg: r.avg === null ? '—' : show('money', r.avg, f) })}{sign(r.returns) > 0 ? ` · ${t('tq_channel_returns', { total: show('money', r.returns, f) })}` : ''}</small>{was ? <small>{t('tq_before', { total: show('money', r.prevNet, f) })} <Change r={r} w={w} /></small> : null}</p></li>
      ))}</ul>}
    </Card>
  );
}
const pct = (v: number, { f }: Words) => `${show('qty', String(v), f)}%`;
function Change({ r, w }: { r: ChannelRow; w: Words }) {
  if (r.change === null) return sign(r.net) === 0 ? null : <b>{w.t('tq_new')}</b>;
  return <b data-up={r.change > 0 || undefined} data-down={r.change < 0 || undefined}>{r.change > 0 ? '↑' : r.change < 0 ? '↓' : '→'} {pct(Math.abs(r.change), w)}</b>;
}
function Promos({ d, w: { t, f } }: { d: Overview; w: Words }) {
  return (
    <Card title={t('tq_promos')}>{d.by_promo.length === 0 ? <p className="ks-none">{t('tq_no_promo')}</p> : (
      <table className="bc-money" aria-label={t('tq_promos')}><thead><tr><th>{t('tq_programme')}</th><th className="ks-num">{t('tq_p_orders')}</th><th className="ks-num">{t('tq_p_discount')}</th><th className="ks-num">{t('tq_p_gifts')}</th></tr></thead>
        <tbody>{d.by_promo.map((p) => <tr key={p.id}><th scope="row">{p.name} <small>{p.code}</small></th><td className="ks-num">{show('qty', String(p.orders), f)}</td><td className="ks-num">{show('money', p.discount, f)}</td><td className="ks-num">{Number(p.gift_qty) ? show('qty', p.gift_qty, f) : ''}</td></tr>)}</tbody></table>
    )}</Card>
  );
}
function Products({ d, x, w }: { d: Overview; x: OverviewQuery; w: Words }) {
  const { t } = w, [typed, setTyped] = useState<Filters>({}), [none, setNone] = useState(false), got = useMemo(() => topGrid(d), [d]), rows = filterRows(d.top, TOP_COLS, typed, w);
  const save = () => { setNone(rows.length === 0); if (rows.length) saveFile(sheetFile(`thong-ke-san-pham-${x.from}-${x.to}-${fileStamp()}`, gridSheet(TOP_COLS, rows, 'rp_u_items', w))); };
  return (
    <Card title={t('tq_products')} more={<Btn size="sm" onClick={save}>{t('fund_excel')}</Btn>}>
      <small>{t('tq_products_hint')}</small>{none && rows.length === 0 ? <p className="st-note" role="status">{t('tq_nothing')}</p> : null}
      {d.top.length === 0 ? <State kind="empty" title={t('tq_none')} /> : <ReportGrid title={t('tq_products')} got={got} cols={TOP_COLS} unit="rp_u_items" filters={typed} setFilters={setTyped} keyOf={(r) => r.sku} w={w} />}
    </Card>
  );
}
