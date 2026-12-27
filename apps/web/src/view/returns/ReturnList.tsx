// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 12:55 AM Johnny Chu - Chu Hoàng Anh] L3-TRA-QL — VIEW lịch sử hoàn hàng: đủ cột, lọc từng cột, dòng cộng, xuất Excel đúng các phiếu đang lọc, bấm dòng xem chi tiết. ADAPT open-pos@104b3075:react/src/features/returns/ReturnsPage.tsx.
import { useRef, useState } from 'react';
import type { ShellT } from '@bizcity/web-shell/i18n-core';
import { dateTime } from '@bizcity/web-shell/format';
import { DataGrid, type Column } from '@bizcity/web-shell/data-grid';
import { Badge, Btn, State } from '@bizcity/web-shell/ui-kit';
import type { Returns } from '../../controller/returns/useReturns';
import type { ReturnRow } from '../../model/returns/api';
import { returnLoadError } from '../../model/returns/errors';
import { customerName, goodsText, itemsOf, methodText, reasonText, returnsSheet, tagsOf } from '../../model/returns/list';
import { showMoney, showQty, sum, type Fmt } from '../../model/sale/money';
import { saveFile } from '../save-file';
import { ReturnDetail } from './ReturnDetail';

export function ReturnList({ r, t, f }: { r: Returns; t: ShellT; f: Fmt }) {
  const { got } = r.list, shown = useRef<ReturnRow[]>([]);
  const [method, setMethod] = useState(''), [open, setOpen] = useState<string | null>(null), [note, setNote] = useState('');
  if (!got) return <State kind="loading" title={t('return_loading')} />;
  if ('error' in got) {
    const e = returnLoadError(got.error, t, f);
    return <State kind="error" error={{ message: t('return_failed'), hint: e.title, code: e.code }} action={<Btn tone="primary" onClick={r.refresh}>{t('retry')}</Btn>} />;
  }
  const { items, count } = got.data;
  if (items.length === 0) return <State kind="empty" title={t('return_none')} />;
  const methods = [...new Set(items.map((x) => x.refund_method))], picked = methods.includes(method) ? method : '', rows = picked ? items.filter((x) => x.refund_method === picked) : items;
  const columns: Column<ReturnRow>[] = [
    { key: 'stt', header: t('stt'), width: 45, value: (x) => rows.indexOf(x) + 1 },
    { key: 'return_no', header: t('return_no'), type: 'code', width: 155, footer: (x) => t('return_count', { n: x.length }) },
    { key: 'sale_no', header: t('return_sale'), type: 'code', width: 155 },
    { key: 'partner', header: t('return_customer'), width: 140, value: (x) => customerName(x, t) },
    { key: 'partner_phone', header: t('return_phone'), type: 'code', width: 105 },
    { key: 'total', header: t('o_total'), type: 'money', width: 105, value: (x) => Number(x.total), render: (x) => showMoney(x.total, f), footer: (x) => <b data-testid="returns-total">{showMoney(sum(x.map((y) => y.total)), f)}</b> },
    { key: 'items', header: t('return_items'), type: 'qty', width: 75, value: (x) => Number(x.items), render: (x) => <span title={goodsText(x, t, f)}>{showQty(x.items, f)}</span>, footer: (x) => showQty(itemsOf(x), f) },
    { key: 'created_at', header: t('return_date'), width: 135, value: (x) => dateTime(x.created_at, f) },
    { key: 'reason', header: t('return_reason'), width: 210, value: (x) => reasonText(x, t, f), render: (x) => <span title={x.reason}>{x.reason}{tagsOf(x, t, f).map((g) => <Badge key={g} tone="warning">{g}</Badge>)}</span> },
    { key: 'refund_method', header: t('return_by'), width: 140, value: (x) => methodText(x, t) },
    { key: 'quay', header: t('counter'), width: 90 },
  ];
  const excel = () => {
    if (shown.current.length === 0) { setNote(t('return_nothing_out')); return; }
    setNote('');
    saveFile(returnsSheet(shown.current, r.range, t, f));
  };
  return (
    <>
      {count > items.length ? <p className="ks-warn" role="alert">{t('return_cut', { n: items.length, all: count })}</p> : null}
      <div className="ks-filters">
        <label className="bz-field">{t('return_by')}<select value={picked} onChange={(e) => setMethod(e.target.value)}><option value="">{t('ra_all')}</option>{methods.map((m) => <option key={m} value={m}>{t(`method.${m}`)}</option>)}</select></label>
        <Btn onClick={excel}>{t('return_excel')}</Btn>
        {note ? <span role="status">{note}</span> : null}
      </div>
      <DataGrid rows={rows} columns={columns} rowKey={(x) => x.return_no} storageKey="kiot.hoan-hang" format={f} viewRef={shown} onRowClick={(x) => setOpen(x.return_no)} />
      {open ? <ReturnDetail key={open} r={r} returnNo={open} onClose={() => setOpen(null)} t={t} f={f} /> : null}
    </>
  );
}
