// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2027-01-01 12:28 AM Johnny Chu - Chu Hoàng Anh] L1-GIAO-DIEN-2 — tiêu đề màn và nút việc tách khỏi khối lọc.
// [2026-12-27 03:05 PM Johnny Chu - Chu Hoàng Anh] L1-QUY — VIEW màn Quản lý quỹ: tiền đang giữ trong két, bốn ô của kỳ, sổ theo ngày, lịch sử ghi tay, phiếu chuyển quỹ. ADAPT open-pos@104b3075:react/src/features/quy/CashFundPage.tsx trên web-shell.
import { useState, type ReactNode } from 'react';
import type { ShellT } from '@bizcity/web-shell/i18n-core';
import { date } from '@bizcity/web-shell/format';
import { DateInput, FilterKitStyles } from '@bizcity/web-shell/filter-kit';
import { Btn, Confirm, State } from '@bizcity/web-shell/ui-kit';
import { useFund, type FundView } from '../../controller/fund/useFund';
import { useSend } from '../../controller/useSend';
import { sendNote } from '../send-note';
import { useSaleT } from '../../i18n/sale';
import type { Fund, FundEntry } from '../../model/fund/api';
import { QUICK, quickRange } from '../../model/fund/rules';
import { NEW_TRANSFER_HASH, TRANSFER_HASH } from '../../model/route';
import type { Identity } from '../../model/sale/api';
import { cashierError } from '../../model/sale/errors';
import { showMoney, sign, type Fmt } from '../../model/sale/money';
import { saveFile } from '../save-file';
import { CounterFrame, type CounterPageProps } from '../sale/CounterFrame';
import { EntrySheet, FundSettingsSheet } from './FundSheets';
import { FundOff, FundSwitch } from './FundSwitch';
import { PageHead } from '../shell/PageHead';

type P = { v: FundView; s: Fund; t: ShellT; f: Fmt };

export function FundPage({ call, identity, onSignedOut }: CounterPageProps & { identity?: Identity }) {
  const v = useFund(call, identity);
  const { t, f } = useSaleT();
  return (
    <CounterFrame c={v} here="fund" call={call} onSignedOut={onSignedOut} t={t} f={f}>
      {() => <main className="ks-orders ks-fund"><FilterKitStyles /><Page v={v} t={t} f={f} /></main>}
    </CounterFrame>
  );
}

const branchName = (b: string, t: ShellT) => b || t('fund_branch_none');
export function BranchPick({ v, t }: { v: Pick<FundView, 'branches' | 'pick'>; t: ShellT }) {
  return <State kind="empty" title={t('fund_pick_branch')} action={<span className="ks-pick">{v.branches.map((b) => <Btn key={b} tone="primary" onClick={() => v.pick(b)}>{branchName(b, t)}</Btn>)}</span>} />;
}
export function BranchSelect({ v, t }: { v: Pick<FundView, 'branches' | 'branch' | 'pick'>; t: ShellT }) {
  return v.branches.length > 1 ? <label className="bz-field">{t('fund_branch')}<select value={v.branch ?? ''} onChange={(e) => v.pick(e.target.value)}>{v.branches.map((b) => <option key={b} value={b}>{branchName(b, t)}</option>)}</select></label> : null;
}

function Page({ v, t, f }: Omit<P, 's'>) {
  const [open, setOpen] = useState<'entry' | 'settings' | null>(null);
  const [fileError, setFileError] = useState<unknown>(null);
  const s = v.fund;
  if (v.mustPick) return <BranchPick v={v} t={t} />;
  if (v.off !== null) return <><PageHead title={t('fund')} /><div className="ks-filters"><BranchSelect v={v} t={t} /></div><FundOff key={v.off} v={v} branch={v.off} t={t} f={f} /></>;
  if (!s) {
    if (!v.error) return <State kind="loading" title={t('fund_loading')} />;
    const e = cashierError(v.error, [], t, f);
    return <State kind="error" error={{ message: t('fund_failed'), hint: e.title, code: e.code }} action={<Btn tone="primary" onClick={v.refresh}>{t('retry')}</Btn>} />;
  }
  const canWrite = Boolean(v.who?.permissions?.includes('kiot:quy-ghi'));
  const done = () => { setOpen(null); v.refresh(); };
  const stale = v.error ?? fileError;
  return (
    <>
      <PageHead title={t('fund')}>
        <Btn disabled={v.busy} onClick={v.refresh}>{t(v.busy ? 'o_refreshing' : 'o_refresh')}</Btn>
        <Btn onClick={() => { setFileError(null); v.api.file(s.chi_nhanh, s).then(saveFile).catch(setFileError); }}>{t('fund_excel')}</Btn>
        <FundSwitch key={s.chi_nhanh} v={v} branch={s.chi_nhanh} on={false} t={t} f={f} />
        {canWrite ? <><Btn onClick={() => setOpen('settings')}>{t('fund_settings')}</Btn><Btn tone="primary" onClick={() => setOpen('entry')}>{t('fund_add')}</Btn></> : null}
      </PageHead>
      <div className="ks-filters">
        <BranchSelect v={v} t={t} />
        <label className="bz-field">{t('fund_from')}<DateInput value={s.from} max={s.today} today={s.today} onValueChange={(x) => { if (x) v.setRange({ from: x, to: s.to }); }} /></label>
        <label className="bz-field">{t('fund_to')}<DateInput value={s.to} max={s.today} today={s.today} onValueChange={(x) => { if (x) v.setRange({ from: s.from > x ? x : s.from, to: x }); }} /></label>
        {QUICK.map((k) => <Btn key={k} onClick={() => v.setRange(quickRange(k, s.today))}>{t(`fund_quick_${k}`)}</Btn>)}
      </div>
      {stale ? <p className="ks-warn" role="alert">{t(v.error ? 'fund_stale' : 'fund_excel_failed')} {cashierError(stale, [], t, f).title}</p> : null}
      <Hero s={s} canWrite={canWrite} t={t} f={f} />
      <div className="ks-stats">
        <Stat label={t('fund_float')} value={s.summary.company_float} hint={t('fund_float_hint')} f={f} />
        <Stat label={t('fund_sold')} value={s.summary.cash_sale} hint={t('fund_sold_hint')} f={f} />
        <Stat label={t('fund_deposited')} value={s.summary.deposit} hint={t('fund_deposited_hint')} f={f} />
        <Stat label={t('fund_refunded')} value={s.summary.cash_refund} hint={t('fund_refunded_hint')} f={f} />
      </div>
      <Book s={s} t={t} f={f} />
      <div className="ks-two"><Entries v={v} s={s} canWrite={canWrite} t={t} f={f} /><Vouchers s={s} t={t} f={f} /></div>
      {open === 'entry' ? <EntrySheet v={v} s={s} onDone={done} onClose={() => setOpen(null)} t={t} f={f} /> : null}
      {open === 'settings' ? <FundSettingsSheet v={v} s={s} onDone={done} onClose={() => setOpen(null)} t={t} f={f} /> : null}
    </>
  );
}

function Hero({ s, canWrite, t, f }: Omit<P, 'v'> & { canWrite: boolean }) {
  return (
    <section className="ks-hero" aria-label={t('fund_balance')}>
      <div><p>{t('fund_balance')}</p><b data-testid="fund-balance">{showMoney(s.balance, f)}đ</b><p><em data-tone={s.status.tone} data-testid="fund-status">{s.status.label}</em></p>{s.status.note ? <small>{s.status.note}</small> : null}</div>
      <div><p>{t('fund_today')}</p><b data-testid="fund-today">{showMoney(s.summary.cash_sale_today, f)}đ</b><small>{t('fund_today_hint')}</small>{canWrite ? <Btn onClick={() => { location.hash = NEW_TRANSFER_HASH; }}>{t('ct_deposit')}</Btn> : null}</div>
    </section>
  );
}
const Stat = ({ label, value, hint, f }: { label: string; value: string; hint: string; f: Fmt }) => <div role="group" aria-label={label}><span>{label}</span><b>{showMoney(value, f)}đ</b><small>{hint}</small></div>;
const Section = ({ title, hint, children }: { title: string; hint: string; children: ReactNode }) => <section className="ks-card" aria-label={title}><h2>{title}</h2><small>{hint}</small>{children}</section>;

function Book({ s, t, f }: Omit<P, 'v'>) {
  const num = (x: string, tone?: string) => <td className="ks-num" data-tone={tone}>{sign(x) === 0 ? '—' : showMoney(x, f)}</td>;
  return (
    <Section title={t('fund_book')} hint={t('fund_book_hint')}>
      {s.before_open ? <p className="ks-warn">{t('fund_before_open')}</p> : null}
      <div className="ks-lines"><table>
        <thead><tr><th>{t('fund_day')}</th>{['opening', 'cash_sale', 'manual_in', 'cash_refund', 'deposit', 'manual_out', 'closing'].map((k) => <th key={k} className="ks-num">{t(`fund_col_${k}`)}</th>)}</tr></thead>
        <tbody>
          {s.rows.length === 0 ? <tr><td colSpan={8} className="ks-none">{t('fund_book_none')}</td></tr> : null}
          {s.rows.map((r) => (
            <tr key={r.date} data-on={r.date === s.today || undefined}>
              <td>{date(r.date, f)} {r.date === s.today ? <b>{t('fund_is_today')}</b> : null}</td>
              <td className="ks-num">{showMoney(r.opening, f)}</td>{num(r.cash_sale, 'good')}{num(r.manual_in, 'good')}{num(r.cash_refund, 'bad')}{num(r.deposit)}{num(r.manual_out, 'bad')}<td className="ks-num"><b>{showMoney(r.closing, f)}</b></td>
            </tr>
          ))}
        </tbody>
      </table></div>
    </Section>
  );
}

function Entries({ v, s, canWrite, t, f }: P & { canWrite: boolean }) {
  const [asking, setAsking] = useState<FundEntry | null>(null);
  const list = (rows: FundEntry[]) => (
    <ul className="ks-list">{rows.map((e) => (
      <li key={e.entry_ref}>
        <div><b>{e.type_label}</b><small>{date(e.entry_date, f)} · {e.entry_code}</small>{e.note ? <span>{e.note}</span> : null}</div>
        <b data-tone={e.direction === 'out' ? 'bad' : 'good'}>{e.direction === 'out' ? '−' : '+'}{showMoney(e.amount, f)}đ</b>
        {canWrite ? <button type="button" className="ks-x" aria-label={t('fund_del', { code: e.entry_code })} title={t('fund_del', { code: e.entry_code })} onClick={() => setAsking(e)}>×</button> : null}
      </li>
    ))}</ul>
  );
  return (
    <Section title={t('fund_history')} hint={t('fund_history_hint')}>
      {s.entries.length > 0 ? list(s.entries) : <p className="ks-none">{t(s.entries_before.length > 0 ? 'fund_history_none' : 'fund_history_empty')}</p>}
      {s.entries_before.length > 0 ? <div data-testid="fund-before"><small>{t('fund_history_before', { amount: showMoney(s.opening_balance, f) })}</small>{list(s.entries_before)}</div> : null}
      {asking ? <DropEntry key={asking.entry_ref} v={v} e={asking} onEnd={() => { setAsking(null); v.refresh(); }} t={t} f={f} /> : null}
    </Section>
  );
}

/** Xoá một khoản: mất trả lời thì hỏi lại đúng lệnh cũ, đóng hộp thì đọc lại sổ. */
function DropEntry({ v, e, onEnd, t, f }: Omit<P, 's'> & { e: FundEntry; onEnd: () => void }) {
  const x = useSend(`${v.scope}:quy-xoa:${e.entry_ref}`, (_: null, key) => v.api.remove(e.entry_ref, key), onEnd);
  return <Confirm open title={t('fund_del_title', { code: e.entry_code })} consequence={sendNote(x, t, f) ?? t('fund_del_text')} confirmLabel={t(x.held ? 'send_again' : 'fund_del_yes')} busy={x.busy || !x.ready} onCancel={onEnd} onConfirm={() => void x.submit(null)} />;
}

function Vouchers({ s, t, f }: Omit<P, 'v'>) {
  return (
    <Section title={t('fund_vouchers')} hint={t('fund_vouchers_hint')}>
      {s.vouchers.length === 0 ? <p className="ks-none">{t('fund_vouchers_none')}</p> : (
        <ul className="ks-list">{s.vouchers.map((x) => <li key={x.transfer_ref}><div><b>{x.code}</b><small>{date(x.date, f)} · {t('fund_voucher_auto')}</small>{x.note ? <span>{x.note}</span> : null}</div><b>−{showMoney(x.amount, f)}đ</b></li>)}</ul>
      )}
      <Btn onClick={() => { location.hash = TRANSFER_HASH; }}>{t('ct_all')}</Btn>
    </Section>
  );
}
