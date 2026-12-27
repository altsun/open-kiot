// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 03:37 PM Johnny Chu - Chu Hoàng Anh] L4-LO-CHON — lô người lập chọn cho dòng đề nghị và phiếu chuyển kho (open-ketoan@e387cf7f4 modules/de-nghi-dieu-chuyen/api/service.ts:63 kiemLo).
//   Chỉ chọn trong lô còn tồn ở kho xuất; không chọn thì hai trường này không có mặt ở dòng, phiếu và chứng từ.
import { Errors } from '@bizcity/platform/core/errors';
import { chooseLots, type LotOnHand } from '@open-kiot/retail-kernel';
import type { Tx } from '../ban-hang/nap.js';
import type { LoDong } from './lo-dong.js';
import { tonLo } from './lo.js';

interface Dong extends LoDong { line_key: string; item_id: string; sku: string; qty_base: string }
export async function ganLo<L extends Dong>(tx: Tx, t: string, kho: string, lines: readonly L[], xin: ReadonlyMap<string, { lot_no: string; exp_date?: string | null | undefined }>): Promise<L[]> {
  const chon = lines.filter((l) => xin.get(l.line_key)?.lot_no), ton = new Map<string, LotOnHand[]>();
  if (!chon.length) return [...lines];
  for (const id of new Set(chon.map((l) => l.item_id))) ton.set(id, await tonLo(tx, t, kho, id));
  const r = chooseLots(chon.map((l) => { const x = xin.get(l.line_key)!; return { lineKey: l.line_key, itemId: l.item_id, qty: l.qty_base, lotNo: x.lot_no, expDate: x.exp_date }; }), ton);
  if ('code' in r) {
    const l = chon.find((x) => x.line_key === r.lineKey)!, no = xin.get(r.lineKey)!.lot_no;
    throw Errors.validation(r.code === 'LOT_UNKNOWN' ? `Lô ${no} của ${l.sku} không còn tồn ở kho ${kho}: chọn lô khác hoặc để tự động` : `Lô ${no} của ${l.sku} chỉ còn ${r.have}`,
      { code: r.code, line_key: r.lineKey, ...(r.code === 'LOT_OVER' ? { have: r.have } : {}) });
  }
  return lines.map((l) => { const c = r.lots.get(l.line_key); return c ? { ...l, lot_no: c.lotNo, exp_date: c.expDate } : l; });
}
