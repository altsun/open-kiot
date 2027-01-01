// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2027-01-01 12:28 AM Johnny Chu - Chu Hoàng Anh] L1-GIAO-DIEN-2 — tiêu đề màn và nút việc tách khỏi khối lọc.
// [2026-12-27 03:19 PM Johnny Chu - Chu Hoàng Anh] L1-CHUYEN-KHO — VIEW màn Phiếu chuyển kho: mỗi dòng một lần chuyển, lọc theo luồng, việc cần xử lý. ADAPT open-pos@104b3075:react/src/features/khoChuyen/ChuyenKhoPage.tsx trên DataGrid của lõi.
import { useState } from 'react';
import type { ShellT } from '@bizcity/web-shell/i18n-core';
import { date } from '@bizcity/web-shell/format';
import { DataGrid, DataGridStyles, type Column } from '@bizcity/web-shell/data-grid';
import { DateInput, FilterKitStyles } from '@bizcity/web-shell/filter-kit';
import { Btn, State } from '@bizcity/web-shell/ui-kit';
import { useStockTransfers, type StockTransfers } from '../../controller/stock/useStockTransfers';
import { useSaleT } from '../../i18n/sale';
import { STOCK_MOVE_HASH, STOCK_MOVE_TABS, stockMoveHash, stockMoveNew, stockMoveTabHash, stockMoveTabOf } from '../../model/route';
import type { Identity } from '../../model/sale/api';
import { cashierError } from '../../model/sale/errors';
import { showQty, sumQty, type Fmt } from '../../model/sale/money';
import { badDays, filterFlow, nearDays, needsAction, STAGES, stageCounts, type Flow, type Stage } from '../../model/stock/flow';
import { BranchPick, BranchSelect } from '../fund/FundPage';
import { saveFile } from '../save-file';
import { sheet } from '../sheet';
import { CounterFrame, type CounterPageProps } from '../sale/CounterFrame';
import { AskSheet, type Ask } from './AskSheet';
import { RequestForm } from './RequestForm';
import { TransferDetail } from './TransferDetail';
import { TransferLogTab } from './TransferLogTab';
import { TransferReportTab } from './TransferReportTab';
import { PageHead } from '../shell/PageHead';

export function StockTransferPage({ call, identity, hash, onSignedOut }: CounterPageProps & { identity?: Identity; hash: string }) {
  const v = useStockTransfers(call, hash, identity);
  const { t, f } = useSaleT(), tab = stockMoveTabOf(hash);
  return (
    <CounterFrame c={v} here="stock-move" call={call} onSignedOut={onSignedOut} t={t} f={f}>
      {() => (
        <main className="ks-orders ks-fund st">
          <DataGridStyles /><FilterKitStyles />
          <nav className="st-tabs" aria-label={t('ck_title')}>{STOCK_MOVE_TABS.map((x) => <a key={x} href={stockMoveTabHash(x)} aria-current={x === tab ? 'page' : undefined}>{t(`ck_tab_${x || 'phieu'}`)}</a>)}</nav>
          {v.mustPick ? <BranchPick v={v} t={t} /> : tab === 'nhat-ky' ? <TransferLogTab v={v} t={t} f={f} /> : tab === 'bao-cao' ? <TransferReportTab v={v} t={t} f={f} /> : <Page v={v} fresh={stockMoveNew(hash)} t={t} f={f} />}
        </main>
      )}
    </CounterFrame>
  );
}

function Page({ v, fresh, t, f }: { v: StockTransfers; /** Địa chỉ yêu cầu mở sẵn hộp lập. */ fresh: boolean; t: ShellT; f: Fmt }) {
  const [draft, setDraft] = useState(v.days);
  const [stage, setStage] = useState<'all' | Stage>('all');
  const [text, setText] = useState('');
  const [empty, setEmpty] = useState(false);
  /** Hộp đề nghị đang mở; `of` null = lập mới. */
  const [picked, setForm] = useState<{ of: string | null } | null>(null);
  const [said, setSaid] = useState(''), [ask, setAsk] = useState<Ask | null>(null);
  const clear = (cn: string) => { setSaid(''); setAsk({ slot: `kho:de-nghi-huy-het:${cn}`, title: t('cl_clear'), text: t('cl_clear_text', { cn }), yes: t('cl_clear'), reason: t('cl_clear_reason'), min: 5, danger: true,
    run: async (key, reason) => { const r = await v.api.clearRequests(cn, reason, key); setSaid(t('cl_cleared', { n: r.cancelled.length })); } }); };
  const all = v.focus ? v.flows.filter(needsAction) : v.flows, rows = filterFlow(all, v.focus ? 'all' : stage, text), counts = stageCounts(v.flows), bad = badDays(draft);
  const excel = () => {
    setEmpty(rows.length === 0);
    if (rows.length > 0) saveFile(sheet('chuyen-kho', t('ck_title'), ['ck_stt', 'ck_request', 'ck_ticket', 'ck_from', 'ck_to', 'ck_date', 'ck_line_count', 'ck_total', 'ct_status'].map((k) => t(k)),
      rows.map((r, i) => [String(i + 1), r.requestNo || '—', r.transferNo || '—', r.from, r.to, date(r.date, f), String(r.lines), showQty(r.qty, f), r.label])));
  };
  const reset = () => { const d = nearDays(v.today); setDraft(d); v.filterDays(d); };
  const edit = v.who?.permissions?.includes('kiot:de-nghi-chuyen-lap') ? (of: string | null) => { setSaid(''); setForm({ of }); } : null;
  // đóng khi chưa rõ kết quả thì đề nghị có thể đã nằm ở máy chủ: đọc lại danh sách
  const form = picked ?? (fresh && edit && v.data ? { of: null } : null);
  const shut = () => { setForm(null); if (fresh) location.hash = STOCK_MOVE_HASH; v.refresh(); };
  const pick = (s: 'all' | Stage) => { setStage(s); if (v.focus) reset(); };
  return (
    <>
      <PageHead title={t('ck_title')}>
        <Btn aria-pressed={v.focus} onClick={() => (v.focus ? reset() : v.setFocus(true))}>{t(v.focus ? 'ck_see_all' : 'ck_focus')}</Btn>
        <Btn disabled={v.busy} onClick={v.refresh}>{t(v.busy ? 'o_refreshing' : 'o_refresh')}</Btn>
        <Btn disabled={!v.data} onClick={excel}>{t('fund_excel')}</Btn>
        {v.data && v.who?.permissions?.includes('kiot:de-nghi-chuyen-duyet') ? <Btn onClick={() => clear(v.data!.branch)}>{t('cl_clear')}</Btn> : null}
        {edit ? <Btn tone="primary" disabled={!v.data} onClick={() => edit(null)}>{t('dn_add')}</Btn> : null}
      </PageHead>
      <div className="ks-filters">
        <BranchSelect v={v} t={t} />
        <label className="bz-field">{t('fund_from')}<DateInput value={draft.from} today={v.today} onValueChange={(from) => setDraft({ ...draft, from })} /></label>
        <label className="bz-field">{t('fund_to')}<DateInput value={draft.to} today={v.today} onValueChange={(to) => setDraft({ ...draft, to })} /></label>
        <Btn disabled={bad} onClick={() => v.filterDays(draft)}>{t('ck_by_day')}</Btn>
        <label className="bz-field">{t('ck_find')}<input type="search" value={text} onChange={(e) => setText(e.target.value)} /></label>
      </div>
      {bad ? <p className="ks-warn" role="alert">{t('ck_bad_days')}</p> : null}
      {empty && rows.length === 0 ? <p className="ks-warn" role="alert">{t('ck_nothing_out')}</p> : null}
      {v.focus ? <p className="ks-warn" role="status">{t('ck_focus_text', { n: all.length })}</p> : null}
      <div className="ks-chips" role="group" aria-label={t('ck_quick')}>
        {STAGES.map((s) => <Btn key={s} aria-pressed={!v.focus && stage === s} data-hot={(s === 'cho-nhan' && counts[s] > 0) || undefined} onClick={() => pick(s)}>{t(`ck_stage_${s}`)} <b>{v.data ? counts[s] : '–'}</b></Btn>)}
      </div>
      {v.data?.cut ? <p className="ks-warn" role="alert">{t('ck_cut')}</p> : null}
      {said ? <p className="st-note" role="status">{said}</p> : null}
      <List v={v} rows={rows} filter={JSON.stringify([v.branch, v.days, v.focus, stage, text])} onEdit={edit} t={t} f={f} />
      {ask ? <AskSheet key={ask.slot} ask={ask} scope={v.scope} onDone={() => { setAsk(null); v.refresh(); }} onClose={() => setAsk(null)} t={t} f={f} /> : null}
      {form ? <RequestForm v={v} of={form.of} onDone={(no) => { setSaid(t(form.of ? 'dn_edited' : 'dn_done', { no })); shut(); }} onClose={shut} t={t} f={f} /> : null}
      {v.open && !form ? <TransferDetail key={v.open.request ?? v.open.ticket} v={v} onEdit={edit} onClose={() => { location.hash = STOCK_MOVE_HASH; }} t={t} f={f} /> : null}
    </>
  );
}

/** Số lần chuyển mỗi trang, như ChuyenKhoPage.tsx:33 của Open POS. */
const PER_PAGE = 50;

function List({ v, rows, filter, onEdit, t, f }: { v: StockTransfers; rows: Flow[]; filter: string; onEdit: ((of: string) => void) | null; t: ShellT; f: Fmt }) {
  // đổi bộ lọc hay khoảng ngày thì về trang đầu; làm mới thì ở nguyên trang đang xem
  const [at, setAt] = useState({ filter, page: 1 });
  if (at.filter !== filter) setAt({ filter, page: 1 });
  if (v.error) {
    const e = cashierError(v.error, [], t, f);
    return <State kind="error" error={{ message: t('ck_failed'), hint: e.title, code: e.code }} action={<Btn tone="primary" onClick={v.refresh}>{t('retry')}</Btn>} />;
  }
  if (!v.data) return <State kind="loading" title={t('ck_loading')} />;
  if (rows.length === 0) return <State kind="empty" title={t('ck_none')} />;
  const columns: Column<Flow>[] = [
    { key: 'requestNo', header: t('ck_request'), type: 'code', width: 160, value: (r) => r.requestNo },
    { key: 'transferNo', header: t('ck_ticket'), type: 'code', width: 160, value: (r) => r.transferNo },
    { key: 'way', header: t('ck_way'), width: 240, value: (r) => `${r.from} → ${r.to}` },
    { key: 'date', header: t('ck_date'), width: 110, value: (r) => date(r.date, f) },
    { key: 'qty', header: t('ck_qty_lines'), width: 130, value: (r) => t('ck_qty_of', { qty: showQty(r.qty, f), n: r.lines }) },
    { key: 'label', header: t('ct_status'), width: 130, render: (r) => <b data-tone={r.tone}>{r.label}</b> },
    ...(onEdit ? [{ key: 'edit', header: '', width: 80, render: (r: Flow) => (r.editable && r.requestRef ? <Btn size="sm" aria-label={t('dn_edit_of', { no: r.requestNo })} onClick={(e) => { e.stopPropagation(); onEdit(r.requestRef!); }}>{t('dn_edit')}</Btn> : null) }] : []),
  ];
  // [2026-12-28 07:05 PM Johnny Chu - Chu Hoàng Anh] L3-MA-LOI — chia trang 50 và dòng tổng của Open POS (ChuyenKhoPage.tsx:84-86, 243-252). Nhiều trang thì tắt lọc và xếp theo cột: hai thứ đó chỉ thấy trang đang mở, ô tìm phía trên mới tìm hết.
  const pages = Math.max(1, Math.ceil(rows.length / PER_PAGE)), page = Math.min(at.page, pages), paged = pages > 1, go = (n: number) => setAt({ filter, page: n });
  return (
    <>
      <DataGrid rows={rows.slice((page - 1) * PER_PAGE, page * PER_PAGE)} columns={paged ? columns.map((c) => ({ ...c, noFilter: true, noSort: true })) : columns} rowKey={(r) => r.key} storageKey="kiot.chuyen-kho" format={f} onRowClick={(r) => { location.hash = stockMoveHash(r.requestRef, r.transferRef); }} />
      <nav className="st-pages" aria-label={t('st_paging')}>
        <span>{t('ck_sum', { n: rows.length, qty: showQty(sumQty(rows.map((r) => r.qty)), f) })}</span>
        {paged ? <><Btn size="sm" disabled={v.busy || page <= 1} onClick={() => go(page - 1)}>{t('st_prev')}</Btn><span>{t('mx_page', { page, pages })}</span><Btn size="sm" disabled={v.busy || page >= pages} onClick={() => go(page + 1)}>{t('st_next')}</Btn></> : null}
      </nav>
    </>
  );
}
