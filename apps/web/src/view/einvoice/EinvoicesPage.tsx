// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2027-01-01 12:28 AM Johnny Chu - Chu Hoàng Anh] L1-GIAO-DIEN-2 — tiêu đề màn và nút việc tách khỏi khối lọc.
// [2026-12-27 05:29 PM Johnny Chu - Chu Hoàng Anh] P5-HDDT-MAN — VIEW màn Gửi thuế: dải tổng, danh sách theo ngày kể cả đơn chưa gửi, xuất Excel, nơi phát hành. ADAPT open-pos@104b3075:react/src/features/einvoice trên DataGrid + DateRange của lõi.
import { useEffect } from 'react';
import type { ShellT } from '@bizcity/web-shell/i18n-core';
import { dateTime } from '@bizcity/web-shell/format';
import { DataGrid, DataGridStyles, type Column } from '@bizcity/web-shell/data-grid';
import { DateRange, FilterKitStyles } from '@bizcity/web-shell/filter-kit';
import { Badge, Btn, Chip, State } from '@bizcity/web-shell/ui-kit';
import { useEinvoices, type Einvoices } from '../../controller/einvoice/useEinvoices';
import { useSaleT } from '../../i18n/sale';
import { adjustmentAction, ageKey, errorNote, failed, GROUPS, LIST_MAX, relatedKey, stateKey, type EinvoiceRow } from '../../model/einvoice/api';
import { adjustmentHash, EINVOICES_HASH, einvoiceHash, SALE_HASH } from '../../model/route';
import { shopInfo } from '../../controller/print/shop-info';
import { SETTINGS_HASH } from '../../model/settings/doc-code';
import type { Identity } from '../../model/sale/api';
import { cashierError } from '../../model/sale/errors';
import { showMoney, type Fmt } from '../../model/sale/money';
import { saveFile } from '../save-file';
import { sheet } from '../sheet';
import { CounterFrame, type CounterPageProps } from '../sale/CounterFrame';
import { AdjustmentSheet } from './AdjustmentSheet';
import { EinvoiceSheet } from './EinvoiceSheet';
import { PageHead } from '../shell/PageHead';

const relatedOf = (x: EinvoiceRow, t: ShellT, q: string): string => { const r = relatedKey(x, q); return r ? t(r[0], r[1]) : ''; }, errorOf = (x: EinvoiceRow, t: ShellT): string => { const e = errorNote(x); return 'key' in e ? t(e.key) : e.text; };
const isAdjust = (x: EinvoiceRow) => x.kind === 'adjustment';
const docNo = (x: EinvoiceRow) => (isAdjust(x) ? x.return_no : x.sale_no), kindKey = (x: EinvoiceRow) => (isAdjust(x) ? 'ei_kind_adjust' : 'ei_kind_sale');
/** Hoá đơn điều chỉnh ghi giảm: tiền hiện số âm. */
const amount = (x: EinvoiceRow, f: Fmt) => (isAdjust(x) ? `−${showMoney(x.total, f)}` : showMoney(x.total, f));
const openRow = (x: EinvoiceRow) => { location.hash = isAdjust(x) ? adjustmentHash(x.return_no) : einvoiceHash(x.sale_id); };
export const toneOf = (s: Parameters<typeof failed>[0]) => (s === 'done' ? 'success' : failed(s) ? 'danger' : s === 'queued' || s === 'issued' ? 'info' : 'warning');

export function EinvoicesPage({ call, identity, hash, onSignedOut }: CounterPageProps & { identity?: Identity; hash: string }) {
  const v = useEinvoices(call, hash, identity);
  const { t, f } = useSaleT();
  // P5-HDDT-CT — Kế toán phát hành thì máy bán không có màn này: về màn bán, mục trên đầu trang cũng ẩn
  const off = v.list.got && 'data' in v.list.got && v.list.got.data.issuer === 'accounting';
  useEffect(() => { if (!off) return; const now = shopInfo.now(); if (now) shopInfo.set({ ...now, einvoice_issuer: 'accounting' }); location.replace(SALE_HASH); }, [off]);
  return (
    <CounterFrame c={v} here="einvoices" call={call} onSignedOut={onSignedOut} t={t} f={f}
      overlay={v.openReturn ? <AdjustmentSheet key={v.openReturn} api={v.api} returnNo={v.openReturn} onChanged={v.refresh} onClose={() => { location.hash = EINVOICES_HASH; }} t={t} f={f} />
        : v.openId ? <EinvoiceSheet key={v.openId} api={v.api} saleId={v.openId} onChanged={v.refresh} onClose={() => { location.hash = EINVOICES_HASH; }} t={t} f={f} /> : null}>
      {() => (
        <main className="ks-orders">
          <DataGridStyles /><FilterKitStyles />
          <PageHead title={t('einvoices')}>
            <Btn disabled={v.list.busy} onClick={v.refresh}>{t(v.list.busy ? 'o_refreshing' : 'o_refresh')}</Btn>
          </PageHead>
          <div className="ks-filters">
            <DateRange from={v.range.from} to={v.range.to} remember={false} onChange={v.setRange} />
            <Btn onClick={v.today}>{t('ei_today')}</Btn>
            <label className="bz-field">{t('ei_find')}<input type="search" autoComplete="off" maxLength={100} value={v.text} placeholder={t('ei_find_ph')} onChange={(e) => v.setText(e.target.value)} /></label>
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
  if (issuer === 'accounting') return <State kind="loading" />; // đang chuyển về màn bán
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
    { key: 'note', header: t('ei_note'), width: 210, value: (x) => relatedOf(x, t, v.q) },
    { key: 'error', header: t('ei_error'), width: 240, value: (x) => errorOf(x, t) },
    { key: 'open', header: '', width: 170, value: () => '', render: (x) => (isAdjust(x) ? <Btn size="sm" onClick={(e) => { e.stopPropagation(); openRow(x); }}>{t(adjustmentAction(x.state))}</Btn> : null) },
  ];
  const excel = () => saveFile(sheet('gui-thue', t('einvoices'), ['stt', 'ei_kind', 'ei_doc', 'ei_time', 'ei_status', 'ei_no', 'ei_buyer', 'ei_tax_code', 'o_total', 'ei_age', 'ei_note', 'ei_error'].map((k) => t(k)),
    rows.map((x, i) => [String(i + 1), t(kindKey(x)), docNo(x), dateTime(x.created_at, f), t(stateKey(x)), x.invoice_no, buyer(x), x.buyer_tax_code, amount(x, f), t(ageKey(x.under24)), relatedOf(x, t, v.q), errorOf(x, t)])));
  return (
    <>
      {issuer === 'none' ? <p className="ks-warn">{t('ei_issuer.none')} <a href={`${SETTINGS_HASH}/hoa-don`}>{t('ei_issuer_open')}</a></p> : null}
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
