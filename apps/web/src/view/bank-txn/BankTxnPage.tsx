// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2027-01-01 12:28 AM Johnny Chu - Chu Hoàng Anh] L1-GIAO-DIEN-2 — tiêu đề màn và nút việc tách khỏi khối lọc.
// [2026-12-27 10:14 PM Johnny Chu - Chu Hoàng Anh] L2-QR-GD — VIEW màn Quản lý giao dịch thanh toán: lọc ngày, bảng 13 cột, tổng của trang, phân trang, xuất Excel. ADAPT open-pos react/src/features/payments/PaymentTransactionsPage.tsx.
import type { ShellT } from '@bizcity/web-shell/i18n-core';
import { Badge, Btn, State } from '@bizcity/web-shell/ui-kit';
import { useBankTxnPage, useBankTxns } from '../../controller/bank-txn/useBankTxn';
import { useSaleT } from '../../i18n/sale';
import { amountText, COLS, pageCount, pageTotal, pageWindow, PAGE_SIZES, sheetRows, statusText, txnStatus, type BankTxn, type BankTxnApi } from '../../model/bank-txn/api';
import type { Identity } from '../../model/sale/api';
import { cashierError } from '../../model/sale/errors';
import type { Fmt } from '../../model/sale/money';
import { saveFile } from '../save-file';
import { sheet } from '../sheet';
import { CounterFrame, type CounterPageProps } from '../sale/CounterFrame';
import './bank-txn.css';
import { PageHead } from '../shell/PageHead';

export function BankTxnPage({ call, identity, onSignedOut }: CounterPageProps & { identity?: Identity }) {
  const x = useBankTxnPage(call, identity), { t, f } = useSaleT();
  return <CounterFrame c={x} here="bank-txn" call={call} onSignedOut={onSignedOut} t={t} f={f}>{(quay) => <List key={quay} api={x.api} quay={quay} t={t} f={f} />}</CounterFrame>;
}
const todayVn = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date());

function List({ api, quay, t, f }: { api: BankTxnApi; quay: string; t: ShellT; f: Fmt }) {
  const today = todayVn(), x = useBankTxns(api, quay, today), data = x.got && 'data' in x.got ? x.got.data : null, rows = data?.rows ?? [], pages = data ? pageCount(data.total, data.size) : 1;
  const excel = () => saveFile(sheet(`giao-dich-${x.q.from}-${x.q.to}`, `${t('bt_title')} ${x.q.from} – ${x.q.to}`, [t('bt_no'), ...COLS.map((k) => t(`bt_c.${k}`))], sheetRows(rows, t)));
  const e = x.got && 'error' in x.got ? cashierError(x.got.error, [], t, f) : null;
  return (
    <main className="ks-orders bt">
      <PageHead title={t('bt_title')}>
        <Btn disabled={x.busy || x.bad} onClick={x.refresh}>{t('bt_refresh')}</Btn>
        <Btn disabled={!rows.length} title={rows.length ? undefined : t('bt_nothing')} onClick={excel}>{t('bt_excel')}</Btn>
      </PageHead>
      <form className="ks-filters" onSubmit={(ev) => { ev.preventDefault(); x.search(); }}>
        <label className="bz-field">{t('bt_from')}<input type="date" value={x.draft.from} max={today} onChange={(ev) => x.range({ from: ev.target.value })} /></label>
        <label className="bz-field">{t('bt_to')}<input type="date" value={x.draft.to} max={today} onChange={(ev) => x.range({ to: ev.target.value })} /></label>
        <label className="bz-field">{t('bt_size')}<select value={x.q.size} onChange={(ev) => x.size(Number(ev.target.value))}>{PAGE_SIZES.map((n) => <option key={n} value={n}>{n}</option>)}</select></label>
        <Btn type="submit" tone="primary" disabled={x.bad || x.busy}>{t('bt_search')}</Btn>
      </form>
      {x.bad ? <p className="ks-err" role="alert">{t('bt_bad_range')}</p> : null}
      {data ? <div className="bt-sum" role="status"><span data-testid="bt-count">{t('bt_count', { n: data.total.toLocaleString('vi-VN'), page: data.page + 1, pages })}</span><Pages page={data.page} total={data.total} size={data.size} busy={x.busy} go={x.page} t={t} /></div> : null}
      {e ? <State kind="error" error={{ message: t('bt_failed'), hint: [e.title, e.hint].filter(Boolean).join('. '), code: e.code }} action={<Btn tone="primary" onClick={x.retry}>{t('retry')}</Btn>} />
        : !data ? <State kind="loading" title={t('bt_loading')} /> : !rows.length ? <State kind="empty" title={t('bt_empty')} /> : <Table rows={rows} first={data.page * data.size} t={t} />}
    </main>
  );
}

function Table({ rows, first, t }: { rows: readonly BankTxn[]; first: number; t: ShellT }) {
  const cell = (r: BankTxn, k: (typeof COLS)[number]) => (k === 'amount' ? amountText(r.amount) : k !== 'status' ? r[k] : txnStatus(r.status) === 'none' ? null
    : <span title={txnStatus(r.status) === 'error' ? t('bt_code', { code: r.status }) : undefined}><Badge tone={txnStatus(r.status) === 'ok' ? 'success' : 'danger'}>{statusText(r.status, t)}</Badge></span>);
  return (
    <div className="bt-wrap"><table className="bz-table">
      <thead><tr><th>{t('bt_no')}</th>{COLS.map((k) => <th key={k} data-num={k === 'amount' || undefined}>{t(`bt_c.${k}`)}</th>)}<th>{t('bt_detail')}</th></tr></thead>
      <tbody>{rows.map((r, i) => <tr key={`${r.id}-${i}`}><td>{first + i + 1}</td>{COLS.map((k) => <td key={k} data-num={k === 'amount' || undefined}>{cell(r, k)}</td>)}
        <td>{/^https:\/\//.test(r.detail_url) ? <a href={r.detail_url} target="_blank" rel="noopener noreferrer">{t('bt_detail')}</a> : null}</td></tr>)}</tbody>
      <tfoot><tr><td>{rows.length}</td><td>{t('bt_total')}</td><td data-num data-testid="bt-total">{pageTotal(rows).toLocaleString('vi-VN')}</td><td colSpan={COLS.length - 1} /></tr></tfoot>
    </table></div>
  );
}

function Pages({ page, total, size, busy, go, t }: { page: number; total: number; size: number; busy: boolean; go: (p: number) => void; t: ShellT }) {
  const items = pageWindow(page, total, size), last = pageCount(total, size) - 1;
  if (!items.length) return null;
  const step = (label: string, text: string, to: number, off: boolean) => <Btn size="sm" aria-label={label} disabled={busy || off} onClick={() => go(to)}>{text}</Btn>;
  return (
    <nav className="ks-chips" aria-label={t('bt_pages')}>
      {step(t('bt_first'), '«', 0, page === 0)}{step(t('bt_prev'), '‹', page - 1, page === 0)}
      {items.map((p, i) => (p === 'gap' ? <span key={`g${i}`}>…</span> : <Btn key={p} size="sm" tone={p === page ? 'primary' : 'default'} aria-current={p === page ? 'page' : undefined} disabled={busy} onClick={() => go(p)}>{p + 1}</Btn>))}
      {step(t('bt_next'), '›', page + 1, page >= last)}{step(t('bt_last'), '»', last, page >= last)}
    </nav>
  );
}
