// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 06:31 PM Johnny Chu - Chu Hoàng Anh] L4-MAN-DN — VIEW bảng dòng hàng của form đề nghị: SL theo ĐVT, tồn, giá, ghi chú, lô, xoá. ADAPT open-pos@104b3075:react/src/features/khoChuyen/TransferRequestFormPage.tsx (DocLinesTable).
import { showMoney, showQty } from '../../model/sale/money';
import { stockIn } from '../../model/stock/lines';
import { lineValue, setText, setUnit, type ReqLine } from '../../model/stock/request';
import type { Lot } from '../../model/stock/request-api';
import { signQty } from '../../model/stock/rows';
import { LotCell } from './LotCell';
import { Empty } from './parts';
import type { TabProps } from './StockPage';

export function RequestLines({ lines, lots, onChange, t, f }: { lines: readonly ReqLine[]; lots: ReadonlyMap<string, Lot[]> | null; onChange: (next: ReqLine[], capped: ReqLine | null) => void } & Pick<TabProps, 't' | 'f'>) {
  const patch = (key: string, p: Partial<ReqLine>) => onChange(lines.map((l) => (l.key === key ? { ...l, ...p } : l)), null);
  const set = (r: { lines: ReqLine[]; capped: ReqLine | null }) => onChange(r.lines, r.capped);
  return (
    <div className="st-table"><table aria-label={t('st_doc_lines')}>
      <thead><tr><th>{t('st_no')}</th><th>{t('st_sku')}</th><th>{t('st_name')}</th><th className="ks-num">{t('st_sl')}</th><th>{t('st_unit_short')}</th><th className="ks-num">{t('st_stock')}</th><th className="ks-num">{t('dn_price')}</th><th className="ks-num">{t('dn_value')}</th><th>{t('st_note')}</th><th>{t('dn_lot')}</th><th /></tr></thead>
      <tbody>
        {lines.length === 0 ? <Empty span={11}>{t('st_lines_none')}</Empty> : null}
        {lines.map((l, i) => {
          const left = stockIn(l), n = { sku: l.sku, n: i + 1 };
          return (
            <tr key={l.key}>
              <td>{i + 1}</td><td><b>{l.sku}</b></td><td>{l.name}</td>
              <td className="ks-num"><input className="ks-num st-sl" inputMode="decimal" autoComplete="off" placeholder="0" aria-label={t('dn_qty_of', n)} value={l.text} onChange={(e) => set(setText(lines, l.key, e.target.value, f))} /></td>
              <td>{l.units.length < 2 ? l.unit : <select aria-label={t('dn_unit_of', n)} value={l.unit} onChange={(e) => set(setUnit(lines, l.key, e.target.value, f))}>{l.units.map((u) => <option key={u.unit}>{u.unit}</option>)}</select>}</td>
              <td className="ks-num" data-neg={signQty(left) <= 0 ? '' : undefined}><b>{showQty(left, f)}</b></td>
              <td className="ks-num">{showMoney(l.units.find((u) => u.unit === l.unit)?.price ?? null, f)}</td><td className="ks-num">{showMoney(lineValue(l, f), f)}</td>
              <td><input autoComplete="off" maxLength={500} aria-label={t('dn_note_of', n)} value={l.note} onChange={(e) => patch(l.key, { note: e.target.value })} /></td>
              <td><LotCell line={l} lots={lots?.get(l.item_id)} onChange={(p) => patch(l.key, p)} t={t} f={f} /></td>
              <td><button type="button" className="ks-x" aria-label={t('dn_del_of', n)} title={t('dn_del_of', n)} onClick={() => onChange(lines.filter((x) => x.key !== l.key), null)}>×</button></td>
            </tr>
          );
        })}
      </tbody>
    </table></div>
  );
}
