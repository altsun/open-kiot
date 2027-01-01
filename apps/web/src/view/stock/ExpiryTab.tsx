// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2027-01-01 12:28 AM Johnny Chu - Chu Hoàng Anh] L1-GIAO-DIEN-2 — tiêu đề màn và nút việc tách khỏi khối lọc.
// [2026-12-27 06:03 PM Johnny Chu - Chu Hoàng Anh] L4-MAN-HAN — VIEW Hàng sắp hết hạn: mức gấp theo ngày còn lại, lọc cột, xem từng lô, Excel. ADAPT open-pos@104b3075:templates/front/pos-expiring.php.
import { useState } from 'react';
import { Btn, Chip, Sheet } from '@bizcity/web-shell/ui-kit';
import { useFresh } from '../../controller/useFresh';
import { showMoney, showQty, sumQty } from '../../model/sale/money';
import { byDate, DAYS, daysText, EXPIRY_COLS, expiryList, expirySheet, inGroups, strategicGroups, urgency, viewExpiry, vnDay, type Expiring } from '../../model/stock/expiry';
import type { Filters } from '../../model/stock/rows';
import { fileStamp, sheetFile } from '../../model/stock/sheet';
import { BranchSelect } from '../fund/FundPage';
import { saveFile } from '../save-file';
import { Empty, FilterRow, opens, Qty, Stale, Waiting } from './parts';
import type { TabProps } from './StockPage';
import { PageHead } from '../shell/PageHead';

export function ExpiryTab({ v, t, f }: TabProps) {
  const [days, setDays] = useState(0);
  const [dated, setDated] = useState(false);
  const [filters, setFilters] = useState<Filters>({});
  const [open, setOpen] = useState<Expiring | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const [none, setNone] = useState(false);
  const r = useFresh(JSON.stringify(['han', v.branch, days, dated]), () => expiryList(v.call, v.branch, days, dated));
  const rows = viewExpiry(inGroups(r.data?.products ?? [], picked), filters, t, f), groups = strategicGroups(r.data?.products ?? []);
  const excel = () => { setNone(rows.length === 0); if (rows.length > 0) saveFile(sheetFile(`thong-ke-san-pham-han-dung-${fileStamp()}`, expirySheet(rows, t))); };
  return (
    <>
      <PageHead title={t('st_tab_han')}>
        <Btn onClick={() => { setFilters({}); setPicked([]); }}>{t('hh_clear')}</Btn>
        <Btn disabled={!r.data} onClick={excel}>{t('fund_excel')}</Btn>
        <Btn disabled={r.busy} onClick={r.again}>{t(r.busy ? 'o_refreshing' : 'o_refresh')}</Btn>
      </PageHead>
      <div className="ks-filters">
        <BranchSelect v={v} t={t} />
        <label className="bz-field">{t('hh_within')}<select value={days} onChange={(e) => setDays(Number(e.target.value))}>{DAYS.map((d) => <option key={d} value={d}>{d === 0 ? t('hh_any') : t('hh_within_n', { n: d })}</option>)}</select></label>
        <label className="bz-field">{t('hh_filter')}<select value={dated ? '1' : ''} onChange={(e) => setDated(e.target.value === '1')}><option value="1">{t('hh_dated')}</option><option value="">{t('hh_all')}</option></select></label>
        {r.data ? <b data-testid="hh-count">{t('hh_count', { n: rows.length, qty: showQty(sumQty(rows.map((x) => x.total_qty)), f) })}</b> : null}
      </div>
      {groups.length > 0 ? (
        <div className="ks-chips" role="group" aria-label={t('hh_groups')}>
          {groups.map((g) => { const on = picked.includes(g.code); return <Chip key={g.code} on={on} aria-pressed={on} onClick={() => setPicked(on ? picked.filter((c) => c !== g.code) : [...picked, g.code])}>{g.label} ({g.n})</Chip>; })}
        </div>
      ) : null}
      {none && rows.length === 0 ? <p className="ks-warn" role="alert">{t('st_no_rows')}</p> : null}
      {!r.data ? <Waiting error={r.error} title="hh_failed" retry={r.again} t={t} f={f} /> : (
        <>
          <Stale error={r.error} t={t} f={f} />
          <div className="st-table"><table aria-label={t('st_tab_han')}>
            <thead>
              <tr><th>{t('st_no')}</th><th>{t('st_sku')}</th><th>{t('st_name')}</th><th className="ks-num">{t('st_price')}</th><th className="ks-num">{t('hh_qty')}</th><th className="ks-num">{t('st_max')}</th><th>{t('hh_exp')}</th></tr>
              <FilterRow cols={[null, ...EXPIRY_COLS]} value={filters} onChange={setFilters} t={t} />
            </thead>
            <tbody>
              {rows.length === 0 ? <Empty span={7}>{t(r.data.products.length === 0 ? 'hh_none' : 'st_none_filter')}</Empty> : null}
              {rows.map((x, i) => (
                <tr key={x.item_id} title={t('hh_open')} {...opens(() => setOpen(x))}>
                  <td>{i + 1}</td><td><b>{x.sku}</b></td><td>{x.name}</td><td className="ks-num">{showMoney(x.sale_price, f)}đ</td><Qty v={x.total_qty} f={f} bold /><Qty v={x.max_qty} f={f} />
                  <td data-hot={urgency(x.min_days_remaining)}><b>{vnDay(x.earliest_exp_date)}</b> {daysText(x.min_days_remaining, t)}</td>
                </tr>
              ))}
            </tbody>
          </table></div>
        </>
      )}
      {open ? <Lots x={open} onClose={() => setOpen(null)} t={t} f={f} /> : null}
    </>
  );
}
function Lots({ x, onClose, t, f }: { x: Expiring; onClose: () => void } & Pick<TabProps, 't' | 'f'>) {
  const rows = byDate(x.entries);
  return (
    <Sheet open title={`${x.sku} · ${x.name}`} onClose={onClose} footer={<Btn onClick={onClose}>{t('st_close')}</Btn>}>
      <p>{t('hh_lots', { n: rows.length, qty: showQty(x.total_qty, f), unit: x.unit })}</p>
      <div className="st-table"><table aria-label={t('hh_lots_of', { sku: x.sku })}>
        <thead><tr><th>{t('hh_lot')}</th><th>{t('hh_exp')}</th><th>{t('hh_days')}</th><th className="ks-num">{t('hh_qty')}</th></tr></thead>
        <tbody>{rows.map((e, i) => <tr key={i}><td>{e.lot_no || t('hh_no_lot')}</td><td>{vnDay(e.exp_date) || '-'}</td><td data-hot={urgency(e.days_remaining)}>{daysText(e.days_remaining, t)}</td><Qty v={e.quantity} f={f} /></tr>)}</tbody>
      </table></div>
    </Sheet>
  );
}
