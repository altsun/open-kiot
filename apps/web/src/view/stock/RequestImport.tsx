// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 06:31 PM Johnny Chu - Chu Hoàng Anh] L4-MAN-DN — VIEW hộp nhập dòng hàng từ Excel: tệp mẫu, xem trước, đối chiếu mã và tồn rồi mới thêm vào lưới. ADAPT open-pos@104b3075:react/src/features/khoChuyen/TransferRequestImportDialog.tsx.
import { useState } from 'react';
import { Btn, Sheet } from '@bizcity/web-shell/ui-kit';
import { newId } from '../../model/http';
import { cashierError } from '../../model/sale/errors';
import { showQty } from '../../model/sale/money';
import type { ReqLine } from '../../model/stock/request';
import type { RequestItem } from '../../model/stock/request-api';
import { matchImport, readImport, type ImportRow, type Miss } from '../../model/stock/request-import';
import { sheetFile } from '../../model/stock/sheet';
import { BookError, readBook } from '../../model/stock/workbook';
import { saveFile } from '../save-file';
import { Empty } from './parts';
import type { TabProps } from './StockPage';

interface P extends Pick<TabProps, 't' | 'f'> { lines: readonly ReqLine[]; keepDup: boolean; onKeepDup: (x: boolean) => void; byCodes: (codes: readonly string[]) => Promise<RequestItem[]>; onAdd: (lines: ReqLine[]) => void; onClose: () => void }
export function RequestImport({ lines, keepDup, onKeepDup, byCodes, onAdd, onClose, t, f }: P) {
  const [rows, setRows] = useState<ImportRow[]>([]);
  const [say, setSay] = useState<{ text: string[]; bad?: boolean }>({ text: [t('dn_i_start')] });
  const [busy, setBusy] = useState(false);
  const bad = rows.some((r) => r.error);
  const read = async (x: File) => {
    setRows([]);
    try {
      const got = readImport(await readBook(new Uint8Array(await x.arrayBuffer())));
      if (!got) return setSay({ text: [t('dn_i_no_header')], bad: true });
      const n = got.filter((r) => r.error).length;
      setRows(got);
      setSay(got.length === 0 ? { text: [t('dn_i_empty')], bad: true } : n > 0 ? { text: [t('dn_i_has_bad', { n, all: got.length })], bad: true } : { text: [t('dn_i_ready', { n: got.length })] });
    } catch (e) { setSay({ text: [t(`ke_file_${e instanceof BookError ? e.code : 'broken'}`)], bad: true }); }
  };
  const miss = (m: Miss) => (m.key === 'dn_i_unknown' ? t(m.key, { row: m.row, sku: m.sku }) : t(m.key, { sku: m.sku, want: m.want, have: m.have }));
  const add = async () => {
    setBusy(true); setSay({ text: [t('dn_i_checking')] });
    try {
      const r = matchImport(rows, lines, await byCodes(rows.map((x) => x.sku)), keepDup, newId, f);
      if ('misses' in r) setSay({ text: r.misses.map(miss), bad: true }); else onAdd(r.lines);
    } catch (e) { setSay({ text: [cashierError(e, [], t, f).title], bad: true }); } finally { setBusy(false); }
  };
  const template = () => saveFile(sheetFile('mau-nhap-lieu-phieu-dieu-chuyen', [['st_sku', 'st_name', 'dn_i_qty', 'dn_i_unit', 'st_note', 'dn_lot_no', 'dn_exp'].map((k) => t(k)), ['', '', { n: '1' }, '', '', '', '']]));
  return (
    <Sheet open title={t('dn_i_title')} busy={busy} onClose={onClose} footer={<><Btn onClick={onClose} disabled={busy}>{t('cancel')}</Btn><Btn tone="primary" disabled={busy || rows.length === 0 || bad} onClick={() => void add()}>{t('dn_i_add')}</Btn></>}>
      <p>{t('dn_i_help')}</p>
      <div className="ks-filters">
        <Btn onClick={template}>{t('dn_i_template')}</Btn>
        <label className="bz-field">{t('dn_i_file')}<input type="file" accept=".xls,.xlsx,.csv" onChange={(e) => { const x = e.target.files?.[0]; e.target.value = ''; if (x) void read(x); }} /></label>
        <label className="st-check"><input type="checkbox" checked={keepDup} onChange={(e) => onKeepDup(e.target.checked)} /> {t('dn_i_keep')}</label>
      </div>
      <div className={say.bad ? 'ks-warn' : 'st-note'} role={say.bad ? 'alert' : 'status'}>{say.text.map((x) => <p key={x}>{x}</p>)}</div>
      <div className="st-table"><table aria-label={t('dn_i_preview')}>
        <thead><tr><th>{t('dn_i_row')}</th><th>{t('st_sku')}</th><th>{t('st_name')}</th><th className="ks-num">{t('dn_i_qty')}</th><th>{t('dn_i_unit')}</th><th>{t('st_note')}</th><th>{t('dn_lot')}</th><th>{t('dn_i_check')}</th></tr></thead>
        <tbody>{rows.length === 0 ? <Empty span={8}>{t('dn_i_none')}</Empty> : rows.map((r) => (
          <tr key={r.row} data-bad={r.error || undefined}><td>{r.row}</td><td>{r.sku}</td><td>{r.name}</td><td className="ks-num">{r.error === 'dn_i_bad_qty' ? r.qty : showQty(r.qty, f)}</td><td>{r.unit}</td><td>{r.note}</td><td>{[r.lot_no, r.exp_date].filter(Boolean).join(' · ')}</td><td>{t(r.error || 'dn_i_ok')}</td></tr>
        ))}</tbody>
      </table></div>
    </Sheet>
  );
}
