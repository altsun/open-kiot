// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 06:24 PM Johnny Chu - Chu Hoàng Anh] L3-CA-CHUYEN-TIEN — VIEW nút Excel tồn kho cuối ca, bấm được trước và sau khi chốt. ADAPT open-pos@104b3075:react/src/features/shift/ShiftPage.tsx:298.
import { useState } from 'react';
import { Btn } from '@bizcity/web-shell/ui-kit';
import { shiftStockSheet } from '../../model/shift/stock-sheet';
import { cashierError } from '../../model/sale/errors';
import { fileStamp, sheetFile } from '../../model/stock/sheet';
import { saveFile } from '../save-file';
import type { ShiftViewProps } from './ShiftPanel';

export function StockExport({ x, who, t, f }: ShiftViewProps) {
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  if (!who?.permissions?.includes('kiot:ton-kho-xem')) return null;
  const run = async () => {
    setBusy(true);
    setError('');
    try {
      const { kho, rows } = await x.stock();
      saveFile(sheetFile(`ton-kho-cuoi-ca-${kho}-${fileStamp()}`, shiftStockSheet(rows, { store: who.tenantName, kho, by: who.userName, at: new Date() })));
    } catch (e) { setError(cashierError(e, [], t, f).title); } finally { setBusy(false); }
  };
  return <><Btn disabled={busy} onClick={() => void run()}>{t('shift_stock_excel')}</Btn>{error ? <p role="alert" className="ks-warn">{error}</p> : null}</>;
}
