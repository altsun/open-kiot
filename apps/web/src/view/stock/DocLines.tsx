// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 04:49 PM Johnny Chu - Chu Hoàng Anh] L4-MAN-XDC — VIEW bảng dòng hàng khi lập phiếu kho: STT, mã, tên, SL, ĐVT, tồn theo ĐVT đang chọn, xoá dòng. ADAPT open-pos@104b3075:react/src/shared/ui/LineUnitCells.tsx.
import { showQty } from '../../model/sale/money';
import { stockIn, type Line } from '../../model/stock/lines';
import { signQty } from '../../model/stock/rows';
import { Empty } from './parts';
import type { TabProps } from './StockPage';

export function DocLines({ lines, onChange, t, f }: { lines: readonly Line[]; onChange: (next: Line[]) => void } & Pick<TabProps, 't' | 'f'>) {
  const patch = (id: string, p: Partial<Line>) => onChange(lines.map((l) => (l.item_id === id ? { ...l, ...p } : l)));
  return (
    <div className="st-table"><table aria-label={t('st_doc_lines')}>
      <thead><tr><th>{t('st_no')}</th><th>{t('st_sku')}</th><th>{t('st_name')}</th><th className="ks-num">{t('st_sl')}</th><th>{t('st_unit_short')}</th><th className="ks-num">{t('st_stock')}</th><th /></tr></thead>
      <tbody>
        {lines.length === 0 ? <Empty span={7}>{t('st_lines_none')}</Empty> : null}
        {lines.map((l, i) => {
          const left = stockIn(l);
          return (
            <tr key={l.item_id}>
              <td>{i + 1}</td><td><b>{l.sku}</b></td><td>{l.name}</td>
              <td className="ks-num"><input className="ks-num st-sl" inputMode="decimal" autoComplete="off" placeholder="0" aria-label={t('st_sl_of', { sku: l.sku })} value={l.text} onChange={(e) => patch(l.item_id, { text: e.target.value })} /></td>
              <td>{l.units.length < 2 ? l.unit : <select aria-label={t('st_unit_of', { sku: l.sku })} value={l.unit} onChange={(e) => patch(l.item_id, { unit: e.target.value })}>{l.units.map((u) => <option key={u.unit}>{u.unit}</option>)}</select>}</td>
              <td className="ks-num" data-neg={signQty(left) <= 0 ? '' : undefined}><b>{showQty(left, f)}</b></td>
              <td><button type="button" className="ks-x" aria-label={t('st_line_del', { sku: l.sku })} title={t('st_line_del', { sku: l.sku })} onClick={() => onChange(lines.filter((x) => x.item_id !== l.item_id))}>×</button></td>
            </tr>
          );
        })}
      </tbody>
    </table></div>
  );
}
