// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2027-01-01 12:28 AM Johnny Chu - Chu Hoàng Anh] L1-GIAO-DIEN-2 — tiêu đề màn và nút việc tách khỏi khối lọc.
// [2026-12-27 06:51 PM Johnny Chu - Chu Hoàng Anh] L4-MAN-NKCK — VIEW báo cáo chuyển kho nội bộ theo dòng hàng: khoảng ngày, chiều, trạng thái, trang, Excel. ADAPT open-pos@104b3075:react/src/features/khoChuyen/InternalTransferReportPage.tsx.
import { useEffect, useMemo, useState } from 'react';
import { date } from '@bizcity/web-shell/format';
import { DateInput } from '@bizcity/web-shell/filter-kit';
import { Btn } from '@bizcity/web-shell/ui-kit';
import type { StockTransfers } from '../../controller/stock/useStockTransfers';
import { useFresh } from '../../controller/useFresh';
import { stockMoveHash } from '../../model/route';
import { showMoney, showQty } from '../../model/sale/money';
import { badDays } from '../../model/stock/flow';
import { fileStamp, sheetFile } from '../../model/stock/sheet';
import { NUMBER_COLS, REPORT_COLS, reportCells, reportSheet, transferLogApi, type ReportQuery } from '../../model/stock/transfer-log';
import { BranchSelect } from '../fund/FundPage';
import { saveFile } from '../save-file';
import { Empty, opens, Stale, Waiting } from './parts';
import type { TabProps } from './StockPage';
import { PageHead } from '../shell/PageHead';

export function TransferReportTab({ v, t, f }: { v: StockTransfers } & Pick<TabProps, 't' | 'f'>) {
  const api = useMemo(() => transferLogApi(v.call), [v.call]);
  const [draft, setDraft] = useState<Omit<ReportQuery, 'page'>>({ from: v.today, to: v.today, direction: 'all', status: 'all' });
  const [q, setQ] = useState<ReportQuery>({ ...draft, page: 1 });
  const [none, setNone] = useState(false);
  const r = useFresh(JSON.stringify(['bcck', v.branch, q]), () => api.report(v.branch, q)), [last, setLast] = useState(r.data);
  useEffect(() => { if (r.data) setLast(r.data); }, [r.data]);
  const d = r.data ?? (r.error ? null : last), bad = badDays(draft) || !draft.from || !draft.to, day = (x: string) => date(x, f);
  const excel = () => { if (!d) return; setNone(d.rows.length === 0); if (d.rows.length > 0) saveFile(sheetFile(`bao-cao-chuyen-kho-noi-bo-${d.from}-${d.to}-${fileStamp()}`, reportSheet(d, day, t))); };
  const show = (c: ReturnType<typeof reportCells>[number], k: string) => (typeof c === 'string' ? c : k === 'st_no' ? c.n : k === 'ck_qty' ? showQty(c.n, f) : showMoney(c.n, f));
  return (
    <>
      <PageHead title={t('ck_tab_bao-cao')}>
        <Btn disabled={r.busy} onClick={r.again}>{t(r.busy ? 'o_refreshing' : 'o_refresh')}</Btn>
        <Btn disabled={!r.data} onClick={excel}>{t('fund_excel')}</Btn>
      </PageHead>
      <div className="ks-filters">
        <BranchSelect v={v} t={t} />
        <label className="bz-field">{t('fund_from')}<DateInput value={draft.from} today={v.today} onValueChange={(from) => setDraft({ ...draft, from })} /></label>
        <label className="bz-field">{t('fund_to')}<DateInput value={draft.to} today={v.today} onValueChange={(to) => setDraft({ ...draft, to })} /></label>
        <label className="bz-field">{t('bc_way')}<select value={draft.direction} onChange={(e) => setDraft({ ...draft, direction: e.target.value as ReportQuery['direction'] })}>{(['all', 'out', 'in'] as const).map((x) => <option key={x} value={x}>{t(`bc_way_${x}`)}</option>)}</select></label>
        <label className="bz-field">{t('ct_status')}<select value={draft.status} onChange={(e) => setDraft({ ...draft, status: e.target.value as ReportQuery['status'] })}>{(['all', 'pending', 'approved', 'rejected'] as const).map((x) => <option key={x} value={x}>{t(`bc_st_${x}`)}</option>)}</select></label>
        <Btn tone="primary" disabled={bad} onClick={() => { setNone(false); setQ({ ...draft, page: 1 }); }}>{t('bc_apply')}</Btn>
      </div>
      {badDays(draft) ? <p className="ks-warn" role="alert">{t('ck_bad_days')}</p> : null}
      {none ? <p className="ks-warn" role="alert">{t('ck_nothing_out')}</p> : null}
      {!d ? <Waiting error={r.error} title="bc_failed" retry={r.again} t={t} f={f} /> : (
        <>
          <Stale error={r.error} t={t} f={f} />
          <div className="st-table"><table aria-label={t('bc_title')} aria-busy={r.busy}>
            <thead><tr>{REPORT_COLS.map((k) => <th key={k} className={NUMBER_COLS.includes(k) ? 'ks-num' : undefined} title={k === 'bc_price' ? t('bc_price_hint') : undefined}>{t(k)}</th>)}</tr></thead>
            <tbody>
              {d.rows.length === 0 ? <Empty span={REPORT_COLS.length}>{t('bc_none')}</Empty> : null}
              {d.rows.map((x, i) => <tr key={`${x.transfer_ref}:${i}`} title={t('st_open_doc')} {...opens(() => { location.hash = stockMoveHash(null, x.transfer_ref); })}>{reportCells(x, i + 1, day, t).map((c, j) => <td key={j} className={NUMBER_COLS.includes(REPORT_COLS[j]!) ? 'ks-num' : undefined}>{show(c, REPORT_COLS[j]!)}</td>)}</tr>)}
            </tbody>
            <tfoot><tr><td>{d.totals.lines}</td><td colSpan={7}>{t('bc_total')}</td><td className="ks-num">{showQty(d.totals.qty, f)}</td><td /><td className="ks-num">{showMoney(d.totals.amount, f)}</td><td colSpan={4} /></tr></tfoot>
          </table></div>
          <nav className="st-pages" aria-label={t('st_paging')}><span>{t('bc_page', { total: d.total, page: d.page, pages: d.pages })}</span><Btn size="sm" disabled={d.page <= 1 || r.busy} onClick={() => setQ({ ...q, page: d.page - 1 })}>{t('st_prev')}</Btn><Btn size="sm" disabled={d.page >= d.pages || r.busy} onClick={() => setQ({ ...q, page: d.page + 1 })}>{t('st_next')}</Btn></nav>
        </>
      )}
    </>
  );
}
