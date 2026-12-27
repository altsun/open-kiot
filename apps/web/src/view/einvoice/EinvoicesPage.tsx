// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 05:29 PM Johnny Chu - Chu Hoàng Anh] P5-HDDT-MAN — VIEW màn Gửi thuế: dải tổng, danh sách theo ngày kể cả đơn chưa gửi, xuất Excel, nơi phát hành. ADAPT open-pos@104b3075:react/src/features/einvoice trên DataGrid + DateRange của lõi.
import { useState } from 'react';
import type { ShellT } from '@bizcity/web-shell/i18n-core';
import { dateTime } from '@bizcity/web-shell/format';
import { DataGrid, DataGridStyles, type Column } from '@bizcity/web-shell/data-grid';
import { DateRange, FilterKitStyles } from '@bizcity/web-shell/filter-kit';
import { Badge, Btn, Chip, State } from '@bizcity/web-shell/ui-kit';
import { useEinvoices, type Einvoices } from '../../controller/einvoice/useEinvoices';
import { useSaleT } from '../../i18n/sale';
import { adjustmentAction, ageKey, failed, friendlyKey, GROUPS, LIST_MAX, stateKey, type EinvoiceRow, type Issuer } from '../../model/einvoice/api';
import { adjustmentHash, EINVOICES_HASH, einvoiceHash } from '../../model/route';
import type { Identity } from '../../model/sale/api';
import { cashierError } from '../../model/sale/errors';
import { showMoney, type Fmt } from '../../model/sale/money';
import { saveFile } from '../save-file';
import { sheet } from '../sheet';
import { CounterFrame, type CounterPageProps } from '../sale/CounterFrame';
import { AdjustmentSheet } from './AdjustmentSheet';
import { EinvoiceSheet } from './EinvoiceSheet';

/** Cột Lỗi / ghi chú: câu dễ hiểu, dấu mã Z. */
const noteOf = (x: EinvoiceRow, t: ShellT): string => {
  const key = x.message ? friendlyKey(x.code, x.message) : null;
  return [x.message ? (key ? t(key) : x.message) : '', x.all_z ? t('ei_all_z') : x.has_z ? t('ei_has_z') : ''].filter(Boolean).join(' · ');
};
const isAdjust = (x: EinvoiceRow) => x.kind === 'adjustment';
const docNo = (x: EinvoiceRow) => (isAdjust(x) ? x.return_no : x.sale_no), kindKey = (x: EinvoiceRow) => (isAdjust(x) ? 'ei_kind_adjust' : 'ei_kind_sale');
/** Hoá đơn điều chỉnh ghi giảm: tiền hiện số âm. */
const amount = (x: EinvoiceRow, f: Fmt) => (isAdjust(x) ? `−${showMoney(x.total, f)}` : showMoney(x.total, f));
const openRow = (x: EinvoiceRow) => { location.hash = isAdjust(x) ? adjustmentHash(x.return_no) : einvoiceHash(x.sale_id); };
export const toneOf = (s: Parameters<typeof failed>[0]) => (s === 'done' ? 'success' : failed(s) ? 'danger' : s === 'queued' || s === 'issued' ? 'info' : 'warning');

export function EinvoicesPage({ call, identity, hash, onSignedOut }: CounterPageProps & { identity?: Identity; hash: string }) {
  const v = useEinvoices(call, hash, identity);
  const { t, f } = useSaleT();
  return (
    <CounterFrame c={v} here="einvoices" call={call} onSignedOut={onSignedOut} t={t} f={f}
      overlay={v.openReturn ? <AdjustmentSheet key={v.openReturn} api={v.api} returnNo={v.openReturn} onChanged={v.refresh} onClose={() => { location.hash = EINVOICES_HASH; }} t={t} f={f} />
        : v.openId ? <EinvoiceSheet key={v.openId} api={v.api} saleId={v.openId} onChanged={v.refresh} onClose={() => { location.hash = EINVOICES_HASH; }} t={t} f={f} /> : null}>
      {() => (
        <main className="ks-orders">
          <DataGridStyles /><FilterKitStyles />
          <div className="ks-filters">
            <DateRange from={v.range.from} to={v.range.to} remember={false} onChange={v.setRange} />
            <Btn onClick={v.today}>{t('ei_today')}</Btn>
            <Btn disabled={v.list.busy} onClick={v.refresh}>{t(v.list.busy ? 'o_refreshing' : 'o_refresh')}</Btn>
          </div>
          <List v={v} t={t} f={f} />
        </main>
      )}
    </CounterFrame>
  );
}

function List({ v, t, f }: { v: Einvoices; t: ShellT; f: Fmt }) {
  const got = v.list.got;
  if (!got) return <State kind="loading" title={t('ei_loading')} />;
  if ('error' in got) {
    const e = cashierError(got.error, [], t, f);
    return <State kind="error" error={{ message: t('ei_failed'), hint: e.title, code: e.code }} action={<Btn tone="primary" onClick={v.refresh}>{t('retry')}</Btn>} />;
  }
  const { issuer, books, counts, items } = got.data, rows = v.group ? items.filter((x) => x.group === v.group) : items;
  const issuerBar = <IssuerBar key={issuer} v={v} issuer={issuer} t={t} f={f} />;
  if (issuer === 'accounting') return <>{issuerBar}<State kind="empty" title={t('ei_accounting')} desc={t('ei_accounting_hint')} /></>;
  const buyer = (x: EinvoiceRow) => x.buyer_name || x.partner_name || t('walk_in');
  const columns: Column<EinvoiceRow>[] = [
    { key: 'stt', header: t('stt'), width: 45, value: (x) => rows.indexOf(x) + 1 },
    { key: 'kind', header: t('ei_kind'), width: 120, value: (x) => t(kindKey(x)) },
    { key: 'doc', header: t('ei_doc'), type: 'code', width: 180, value: docNo, footer: (x) => t('o_count', { n: x.length }) },
    { key: 'created_at', header: t('ei_time'), width: 130, value: (x) => dateTime(x.created_at, f) },
    { key: 'state', header: t('ei_status'), width: 130, value: (x) => t(stateKey(x)), render: (x) => <Badge tone={toneOf(x.state)}>{t(stateKey(x))}</Badge> },
    { key: 'invoice_no', header: t('ei_no'), type: 'code', width: 130 },
    { key: 'buyer_name', header: t('ei_buyer'), width: 170, value: buyer },
    { key: 'buyer_tax_code', header: t('ei_tax_code'), width: 120 },
    { key: 'total', header: t('o_total'), type: 'money', width: 100, value: (x) => (isAdjust(x) ? -Number(x.total) : Number(x.total)), render: (x) => amount(x, f) },
    { key: 'under24', header: t('ei_age'), width: 150, value: (x) => t(ageKey(x.under24)) },
    { key: 'note', header: t('ei_note'), width: 260, value: (x) => noteOf(x, t) },
    { key: 'open', header: '', width: 170, value: () => '', render: (x) => (isAdjust(x) ? <Btn size="sm" onClick={(e) => { e.stopPropagation(); openRow(x); }}>{t(adjustmentAction(x.state))}</Btn> : null) },
  ];
  const excel = () => saveFile(sheet('gui-thue', t('einvoices'), ['stt', 'ei_kind', 'ei_doc', 'ei_time', 'ei_status', 'ei_no', 'ei_buyer', 'ei_tax_code', 'o_total', 'ei_age', 'ei_note'].map((k) => t(k)),
    rows.map((x, i) => [String(i + 1), t(kindKey(x)), docNo(x), dateTime(x.created_at, f), t(stateKey(x)), x.invoice_no, buyer(x), x.buyer_tax_code, amount(x, f), t(ageKey(x.under24)), noteOf(x, t)])));
  return (
    <>
      {issuerBar}
      {books.length ? <p className="ks-warn" role="alert">{t('ks_banner', { list: books.map((b) => (b.branch ? `${b.branch}: ${b.label}` : b.label)).join('; ') })}</p> : null}
      <div className="ks-chips" role="group" aria-label={t('ei_status')}>
        {GROUPS.map((g) => <Chip key={g} on={v.group === g} aria-pressed={v.group === g} onClick={() => v.setGroup(v.group === g ? null : g)}>{t(`ei_group.${g}`, { n: counts[g] })}</Chip>)}
        <Btn size="sm" disabled={rows.length === 0} onClick={excel}>{t('ei_excel')}</Btn>
      </div>
      {items.length >= LIST_MAX ? <p className="ks-warn" role="alert">{t('o_cut', { n: items.length })}</p> : null}
      {rows.length === 0 ? <State kind="empty" title={t('ei_none')} />
        : <DataGrid rows={rows} columns={columns} rowKey={(x) => `${x.sale_id}${x.return_no}`} storageKey="kiot.gui-thue" format={f} onRowClick={openRow} />}
    </>
  );
}

const ISSUERS: readonly Issuer[] = ['none', 'kiot', 'accounting'];
/** Nơi phát hành hoá đơn: ai cũng thấy, người có quyền sửa cấu hình mới đổi được, kèm lý do. */
function IssuerBar({ v, issuer, t, f }: { v: Einvoices; issuer: Issuer; t: ShellT; f: Fmt }) {
  const [next, setNext] = useState<Issuer | null>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const save = async () => { setBusy(true); setError(null); try { await v.setIssuer(next!, reason.trim()); } catch (e) { setError(e); } finally { setBusy(false); } };
  if (next === null) return <p className={issuer === 'none' ? 'ks-warn' : undefined}>{t(`ei_issuer.${issuer}`)} {v.canSetIssuer ? <Btn size="sm" onClick={() => setNext(issuer)}>{t('ei_issuer_change')}</Btn> : null}</p>;
  return (
    <form className="ks-filters" onSubmit={(e) => { e.preventDefault(); void save(); }}>
      <label className="bz-field">{t('ei_issuer_label')}<select value={next} onChange={(e) => setNext(e.target.value as Issuer)}>{ISSUERS.map((i) => <option key={i} value={i}>{t(`ei_issuer.${i}`)}</option>)}</select></label>
      <label className="bz-field">{t('ei_issuer_reason')}<input value={reason} maxLength={500} onChange={(e) => setReason(e.target.value)} /></label>
      <Btn type="submit" tone="primary" disabled={busy || next === issuer || reason.trim().length < 3}>{t('ei_issuer_save')}</Btn>
      <Btn onClick={() => setNext(null)}>{t('o_close')}</Btn>
      {error ? <p className="ks-warn" role="alert">{cashierError(error, [], t, f).title}</p> : null}
    </form>
  );
}
