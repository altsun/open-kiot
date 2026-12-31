// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2027-01-01 12:28 AM Johnny Chu - Chu Hoàng Anh] L1-GIAO-DIEN-2 — tiêu đề màn và nút việc tách khỏi khối lọc.
// [2026-12-27 04:49 PM Johnny Chu - Chu Hoàng Anh] L4-MAN-XDC — VIEW danh sách phiếu xuất điều chỉnh: lọc từng cột ở máy chủ, chia trang, Excel mọi trang, mở chi tiết, lập phiếu. ADAPT open-pos@104b3075:react/src/features/khoTonXuat/AdjustmentExportPage.tsx.
import { useEffect, useMemo, useState } from 'react';
import { dateTime } from '@bizcity/web-shell/format';
import { Btn } from '@bizcity/web-shell/ui-kit';
import { useFresh } from '../../controller/useFresh';
import { useSettled } from '../../controller/stock/useStock';
import { cashierError } from '../../model/sale/errors';
import { showQty } from '../../model/sale/money';
import { issueListSheet } from '../../model/stock/issue';
import { issueApi, ISSUE_FILTERS, type IssueFilters } from '../../model/stock/issue-api';
import { fileStamp, sheetFile } from '../../model/stock/sheet';
import { BranchSelect } from '../fund/FundPage';
import { saveFile } from '../save-file';
import { IssueDetail, IssueForm } from './IssueSheets';
import { Empty, FilterRow, opens, Stale, Waiting } from './parts';
import type { TabProps } from './StockPage';
import { PageHead } from '../shell/PageHead';

export function IssueTab({ v, t, f }: TabProps) {
  const api = useMemo(() => issueApi(v.call), [v.call]);
  const [filters, setFilters] = useState<IssueFilters>({});
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState<'form' | { of: string } | null>(null);
  const [note, setNote] = useState<{ text: string; bad?: boolean } | null>(null);
  const [exporting, setExporting] = useState(false);
  const q = useSettled(filters, 300);
  const r = useFresh(JSON.stringify(['xdc', v.branch, q, page]), () => api.list(v.branch, q, page)), d = r.data;
  // giữ bảng cũ khi đổi bộ lọc hoặc đổi trang: ô đang gõ không mất con trỏ
  const [last, setLast] = useState(d);
  useEffect(() => { if (d) setLast(d); }, [d]);
  const see = d ?? last;
  if (!see) return <Waiting error={r.error} title="st_issue_failed" retry={r.again} t={t} f={f} />;
  const canWrite = Boolean(v.who?.permissions?.includes('kiot:xuat-dc-lap')), when = (x: string) => dateTime(x, f);
  const done = (text: string) => { setOpen(null); setNote({ text }); r.again(); };
  /** Đóng khi chưa rõ kết quả thì phiếu có thể đã nằm ở máy chủ: đọc lại danh sách. */
  const shut = () => { setOpen(null); r.again(); };
  const excel = async () => {
    setExporting(true); setNote(null);
    try {
      const rows = await api.all(v.branch, q);
      if (rows.length === 0) setNote({ text: t('st_issue_no_rows') });
      else saveFile(sheetFile(`danh-sach-xuat-dieu-chinh-${fileStamp()}`, issueListSheet(rows, when, t)));
    } catch (e) { setNote({ text: `${t('fund_excel_failed')} ${cashierError(e, [], t, f).title}`, bad: true }); } finally { setExporting(false); }
  };
  return (
    <>
      <PageHead title={t('st_tab_dc')}>
        <Btn disabled={r.busy} onClick={() => { setNote(null); r.again(); }}>{t(r.busy ? 'o_refreshing' : 'o_refresh')}</Btn>
        <Btn disabled={exporting} onClick={() => void excel()}>{t('fund_excel')}</Btn>
        {canWrite ? <Btn tone="primary" onClick={() => { setNote(null); setOpen('form'); }}>{t('st_issue_add')}</Btn> : null}
      </PageHead>
      <div className="ks-filters">
        <BranchSelect v={v} t={t} /><span>{t('st_issue_hint')}</span>
      </div>
      <Stale error={r.error} t={t} f={f} />
      {note ? <p className={note.bad ? 'ks-warn' : 'st-note'} role={note.bad ? 'alert' : 'status'}>{note.text}</p> : null}
      <div className="st-table"><table aria-label={t('st_tab_dc')}>
        <thead>
          <tr>{ISSUE_FILTERS.map((k) => <th key={k} className={k === 'lines' || k === 'total_qty' ? 'ks-num' : undefined}>{t(`st_${k}`)}</th>)}</tr>
          <FilterRow cols={ISSUE_FILTERS} value={filters as Record<string, string>} onChange={(x) => { setFilters(x); setPage(1); }} t={t} />
        </thead>
        <tbody>
          {see.rows.length === 0 ? <Empty span={6}>{t(Object.values(q).some((x) => x.trim()) ? 'st_none_filter' : 'st_issue_none')}</Empty> : null}
          {see.rows.map((x) => (
            <tr key={x.issue_ref} title={t('st_open_doc')} {...opens(() => setOpen({ of: x.issue_ref }))}>
              <td><b>{x.issue_no}</b></td><td>{x.reason_label}</td><td>{x.status_label}</td><td className="ks-num">{x.total_items}</td><td className="ks-num">{showQty(x.total_qty, f)}</td><td>{when(x.created_at)}</td>
            </tr>
          ))}
        </tbody>
      </table></div>
      <nav className="st-pages" aria-label={t('st_paging')}><span>{t('st_page', { total: see.total, page: see.page, pages: see.pages })}</span><Btn size="sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>{t('st_prev')}</Btn><Btn size="sm" disabled={page >= see.pages} onClick={() => setPage(page + 1)}>{t('st_next')}</Btn></nav>
      {open === 'form' ? <IssueForm v={v} api={api} onDone={(no) => done(t('st_issue_done', { code: no }))} onClose={shut} t={t} f={f} />
        : open ? <IssueDetail v={v} api={api} of={open.of} onCancelled={(no) => done(t('st_issue_cancelled', { code: no }))} onClose={shut} t={t} f={f} /> : null}
    </>
  );
}
