// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 07:13 PM Johnny Chu - Chu Hoàng Anh] L4-MAN-DM — VIEW hộp nhập Excel vào phiếu đăng ký tồn max: tệp mẫu, xem trước từng dòng, còn dòng lỗi thì chưa nhập được. ADAPT open-pos@104b3075:react/src/features/thietLap/StockMaxImportDialog.tsx; Kiot đọc trang đầu của tệp và kiểm mã ngay lúc xem trước.
import { useState } from 'react';
import { Btn, Sheet } from '@bizcity/web-shell/ui-kit';
import type { ShellT } from '@bizcity/web-shell/i18n-core';
import { newId } from '../../model/http';
import { cashierError } from '../../model/sale/errors';
import { showQty, type Fmt } from '../../model/sale/money';
import type { HaveRow, NewRow } from '../../model/stock/max';
import type { MaxKind, Suggest } from '../../model/stock/max-api';
import { checkSkus, colsOf, haveFrom, newFrom, readMax, templateRows, type ImportRow } from '../../model/stock/max-import';
import { sheetFile } from '../../model/stock/sheet';
import { BookError, readBook } from '../../model/stock/workbook';
import { saveFile } from '../save-file';
import { Empty } from './parts';

export function MaxImport({ kind, byCodes, onAdd, onClose, t, f }: { kind: MaxKind; byCodes: (codes: readonly string[]) => Promise<Suggest[]>; onAdd: (have: HaveRow[], fresh: NewRow[]) => void; onClose: () => void; t: ShellT; f: Fmt }) {
  const [rows, setRows] = useState<ImportRow[]>([]), [items, setItems] = useState<Suggest[]>([]), [busy, setBusy] = useState(false), [say, setSay] = useState<{ text: string; bad?: boolean }>({ text: t('mx_i_start') });
  const cols = colsOf(kind), need = cols.filter((c) => c.must).map((c) => `"${t(c.label)}"`).join(', '), bad = rows.filter((r) => r.errors.length > 0).length;
  const read = async (x: File) => {
    setRows([]); setBusy(true); setSay({ text: t('mx_i_reading') });
    try {
      const got = readMax(kind, await readBook(new Uint8Array(await x.arrayBuffer())));
      if (!got) return setSay({ text: t('mx_i_no_header', { cols: need }), bad: true });
      if (got.length === 0) return setSay({ text: t('mx_i_empty'), bad: true });
      const found = kind === 'existing' ? await byCodes(got.map((r) => r.v.sku)) : [], all = kind === 'existing' ? checkSkus(got, found) : got, ok = all.filter((r) => r.errors.length === 0).length;
      setItems(found); setRows(all); setSay({ text: t(ok < all.length ? 'mx_i_has_bad' : 'mx_i_ready', { ok, all: all.length }), bad: ok < all.length });
    } catch (e) { setSay({ text: e instanceof BookError ? t(`ke_file_${e.code}`) : cashierError(e, [], t, f).title, bad: true }); } finally { setBusy(false); }
  };
  return (
    <Sheet open title={t('mx_i_title')} busy={busy} onClose={onClose} footer={<><Btn onClick={onClose} disabled={busy}>{t('cancel')}</Btn><Btn tone="primary" disabled={busy || rows.length === 0 || bad > 0} onClick={() => (kind === 'existing' ? onAdd(haveFrom(rows, items, f), []) : onAdd([], newFrom(rows, newId, f)))}>{t('dn_i_add')}</Btn></>}>
      <p>{t(kind === 'existing' ? 'mx_i_help_have' : 'mx_i_help_new', { cols: need })}</p>
      <div className="ks-filters">
        <Btn onClick={() => saveFile(sheetFile(`mau-dang-ky-max-${kind === 'existing' ? 'hang-co-san' : 'hang-moi'}`, templateRows(kind, t)))}>{t('mx_i_template')}</Btn>
        <label className="bz-field">{t('dn_i_file')}<input type="file" accept=".xls,.xlsx,.csv" onChange={(e) => { const x = e.target.files?.[0]; e.target.value = ''; if (x) void read(x); }} /></label>
      </div>
      <p className={say.bad ? 'ks-warn' : 'st-note'} role={say.bad ? 'alert' : 'status'}>{say.text}</p>
      <div className="st-table"><table aria-label={t('dn_i_preview')}>
        <thead><tr><th>{t('dn_i_row')}</th>{cols.map((c) => <th key={c.k}>{t(c.label)}</th>)}<th>{t('dn_i_check')}</th></tr></thead>
        <tbody>{rows.length === 0 ? <Empty span={cols.length + 2}>{t('dn_i_none')}</Empty> : rows.map((r) => (
          <tr key={r.row} data-bad={r.errors.length ? '' : undefined}><td>{r.row}</td>{cols.map((c) => <td key={c.k}>{(c.k === 'max' || c.k === 'pack') && /^\d+(\.\d+)?$/.test(r.v[c.k]) ? showQty(r.v[c.k], f) : r.v[c.k]}</td>)}<td>{r.errors.length ? r.errors.map((e) => t(e)).join(', ') : t('dn_i_ok')}</td></tr>
        ))}</tbody>
      </table></div>
    </Sheet>
  );
}
