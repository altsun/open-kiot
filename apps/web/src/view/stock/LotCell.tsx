// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 06:31 PM Johnny Chu - Chu Hoàng Anh] L4-MAN-DN — VIEW ô Lô của dòng đề nghị: để tự động (hạn gần trước) hoặc chọn một lô còn tồn của chi nhánh gửi, không gõ tay. PORT open-pos@104b3075:react/src/features/khoChuyen/ChonLo.tsx.
import { useState } from 'react';
import { date } from '@bizcity/web-shell/format';
import { Btn, Sheet } from '@bizcity/web-shell/ui-kit';
import type { ReqLine } from '../../model/stock/request';
import type { Lot } from '../../model/stock/request-api';
import { Qty } from './parts';
import type { TabProps } from './StockPage';

type P = Pick<TabProps, 't' | 'f'>;
const lotText = (l: { lot_no: string; exp_date?: string | null | undefined }, { t, f }: P): string => t('dn_lot_line', { no: l.lot_no || t('dn_lot_no_number'), exp: l.exp_date ? date(l.exp_date, f) : t('dn_lot_no_exp') });

export function LotCell({ line, lots, onChange, t, f }: P & { line: ReqLine; lots: readonly Lot[] | undefined; onChange: (p: Pick<ReqLine, 'lot_no' | 'exp_date'>) => void }) {
  const [open, setOpen] = useState(false);
  // tệp nhập có thể chỉ ghi số lô: hiện hạn của lô cùng số, hạn gần trước
  const known = lots?.find((l) => l.lot_no.toUpperCase() === line.lot_no.toUpperCase()), first = lots?.[0];
  return (
    <div className="st-lot">
      <span data-testid="dn-lot">{line.lot_no ? lotText({ lot_no: line.lot_no, exp_date: line.exp_date === undefined ? known?.exp_date : line.exp_date }, { t, f }) : first ? t('dn_lot_auto_of', { lot: lotText(first, { t, f }) }) : t('dn_lot_auto')}</span>
      <Btn size="sm" disabled={!lots?.length} title={t(lots?.length ? 'dn_lot_pick_hint' : 'dn_lot_none')} aria-label={t('dn_lot_pick_of', { sku: line.sku })} onClick={() => setOpen(true)}>{t('dn_lot_pick')}</Btn>
      {line.lot_no ? <Btn size="sm" tone="ghost" aria-label={t('dn_lot_drop_of', { sku: line.sku })} onClick={() => onChange({ lot_no: '', exp_date: undefined })}>{t('dn_lot_drop')}</Btn> : null}
      {!open ? null : (
        <Sheet open title={t('dn_lot_title', { sku: line.sku, name: line.name })} onClose={() => setOpen(false)} footer={<Btn onClick={() => setOpen(false)}>{t('st_close')}</Btn>}>
          <div className="st-table"><table aria-label={t('dn_lots')}>
            <thead><tr><th>{t('dn_lot_no')}</th><th>{t('dn_exp')}</th><th className="ks-num">{t('st_stock')}</th><th /></tr></thead>
            <tbody>{lots?.map((l, i) => (
              <tr key={`${l.lot_no}|${l.exp_date ?? ''}`}><td>{l.lot_no || t('dn_lot_no_number')}{i === 0 ? <small> {t('dn_lot_first')}</small> : null}</td><td>{l.exp_date ? date(l.exp_date, f) : t('dn_lot_no_exp')}</td><Qty v={l.qty} f={f} />
                <td><Btn size="sm" disabled={!l.lot_no} title={l.lot_no ? undefined : t('dn_lot_cannot')} onClick={() => { onChange({ lot_no: l.lot_no, exp_date: l.exp_date }); setOpen(false); }}>{t('dn_lot_take')}</Btn></td></tr>
            ))}</tbody>
          </table></div>
          <p>{t('dn_lot_help')}</p>
        </Sheet>
      )}
    </div>
  );
}
