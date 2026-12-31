// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2027-01-01 12:28 AM Johnny Chu - Chu Hoàng Anh] L1-GIAO-DIEN-2 — tiêu đề màn và nút việc tách khỏi khối lọc.
// [2026-12-27 04:22 PM Johnny Chu - Chu Hoàng Anh] L4-MAN-TON — VIEW Sổ kho theo mặt hàng: tồn đầu, các cột nhập xuất, tồn cuối trong kỳ; bấm dòng mở Thẻ kho. ADAPT open-pos@104b3075:react/src/features/khoTonXuat/StockLedgerPage.tsx.
import { useState } from 'react';
import { Btn } from '@bizcity/web-shell/ui-kit';
import { useFresh } from '../../controller/useFresh';
import { showQty } from '../../model/sale/money';
import type { Period } from '../../model/stock/api';
import { stockHash } from '../../model/stock/route';
import { LEDGER_KEYS, ledgerSheet, ledgerTotals, rowKey, skuCount, viewLedger, type Filters } from '../../model/stock/rows';
import { fileStamp, sheetFile } from '../../model/stock/sheet';
import { BranchSelect } from '../fund/FundPage';
import { saveFile } from '../save-file';
import { Empty, FilterRow, hintOf, KhoPick, opens, PeriodPick, Qty, Stale, Waiting } from './parts';
import type { TabProps } from './StockPage';
import { PageHead } from '../shell/PageHead';

export function LedgerTab({ v, t, f }: TabProps) {
  const [period, setPeriod] = useState<Period>({});
  const r = useFresh(JSON.stringify(['so', v.branch, period]), () => v.api.ledger(v.branch, period));
  const [kho, setKho] = useState('');
  const [filters, setFilters] = useState<Filters>({});
  const [note, setNote] = useState('');
  const d = r.data, rows = d ? viewLedger(d.rows, kho, filters) : [], sum = ledgerTotals(rows);
  const excel = () => {
    if (!d || rows.length === 0) return setNote(t('st_no_rows'));
    setNote('');
    saveFile(sheetFile(`so-kho-theo-mat-hang-${d.from}-${d.to}-${fileStamp()}`, ledgerSheet(rows, t)));
  };
  return (
    <>
      <PageHead title={t('st_tab_so')}>
        <Btn disabled={r.busy} onClick={() => { setNote(''); r.again(); }}>{t(r.busy ? 'o_refreshing' : 'o_refresh')}</Btn>
        <Btn onClick={excel}>{t('fund_excel')}</Btn>
      </PageHead>
      <div className="ks-filters">
        <BranchSelect v={v} t={t} />
        <PeriodPick value={period} onChange={setPeriod} t={t} />
        <KhoPick khos={d?.khos ?? []} value={kho} onChange={setKho} t={t} />
        <b data-testid="st-count">{t('st_count', { n: skuCount(rows) })}</b>
      </div>
      {note ? <p className="st-note" role="status">{note}</p> : null}
      {!d ? <Waiting error={r.error} title="st_ledger_failed" retry={r.again} t={t} f={f} /> : (
        <>
          <Stale error={r.error} t={t} f={f} />
          <div className="st-table"><table aria-label={t('st_tab_so')}>
            <thead>
              <tr><th className="ks-num">{t('st_no')}</th><th>{t('st_sku')}</th><th>{t('st_name')}</th><th>{t('st_kho')}</th>{LEDGER_KEYS.map((k) => <th key={k} className="ks-num" title={hintOf(k, t)}>{t(`st_${k}`)}</th>)}<th>{t('st_unit')}</th></tr>
              <FilterRow cols={[null, 'sku', 'name', 'kho', ...LEDGER_KEYS.map(() => null), 'unit']} value={filters} onChange={setFilters} t={t} />
            </thead>
            <tbody>
              {rows.length === 0 ? <Empty span={16}>{t(d.rows.length === 0 ? 'st_none' : 'st_none_filter')}</Empty> : null}
              {rows.map((x, i) => (
                <tr key={rowKey(x)} title={t('st_open_card')} {...opens(() => { location.hash = stockHash('the', x.sku); })}>
                  <td className="ks-num">{i + 1}</td><td><b>{x.sku}</b></td><td>{x.name}</td><td>{x.kho}</td>{LEDGER_KEYS.map((k) => <Qty key={k} v={x[k]} f={f} />)}<td>{x.unit}</td>
                </tr>
              ))}
            </tbody>
            {rows.length === 0 ? null : <tfoot><tr><td colSpan={4}>{t(kho ? 'st_total_kho' : 'st_total')}</td>{LEDGER_KEYS.map((k) => <td key={k} className="ks-num">{showQty(sum[k], f)}</td>)}<td /></tr></tfoot>}
          </table></div>
        </>
      )}
    </>
  );
}
