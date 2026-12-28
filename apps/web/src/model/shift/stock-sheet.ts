// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 06:24 PM Johnny Chu - Chu Hoàng Anh] L3-CA-CHUYEN-TIEN — MODEL thuần: Excel tồn kho cuối ca, mặt hàng tồn khác 0 ở kho của quầy. ADAPT open-pos@104b3075:react/src/features/shift/stockExport.ts. Tệp luôn là tiếng Việt như phiếu chốt ca.
import { dateTime } from '@bizcity/web-shell/format';
import { sum } from '../sale/money';
import type { StockRow } from '../stock/api';
import { num, type Cell } from '../stock/sheet';

export function shiftStockSheet(all: readonly Pick<StockRow, 'sku' | 'name' | 'unit' | 'qty'>[], x: { store: string; kho: string; by: string; at: Date }): Cell[][] {
  const rows = all.filter((r) => Number(r.qty) !== 0);
  return [
    ['TỒN KHO CUỐI CA'], [`Cửa hàng: ${x.store} (${x.kho})`], [`Thời điểm: ${dateTime(x.at.toISOString(), { locale: 'vi' })}`], [`Người xuất: ${x.by}`], [],
    ['STT', 'Mã hàng', 'Tên hàng', 'ĐVT', 'Số lượng'],
    ...rows.map((r, i): Cell[] => [num(String(i + 1)), r.sku, r.name, r.unit, num(r.qty)]),
    ['', '', 'TỔNG CỘNG', '', num(sum(rows.map((r) => r.qty)))],
  ];
}
