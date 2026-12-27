// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 06:05 PM Johnny Chu - Chu Hoàng Anh] L1-BILLZ-DON — gom chương trình khuyến mại của đơn đã lưu để xem: theo dòng, theo chương trình. Khoản giảm từng dòng là số máy chủ đã ghi.
import { sign, sum, sumQty } from '../sale/money';
import type { OrderDetail, PromoUse } from './api';

export interface PromoSum { program_id: string; code: string; name: string; via_coupon: boolean; discount: string; gifts: string }
type Of = Pick<OrderDetail, 'promotions'> & { lines: readonly { line_key: string; qty: string }[] };

function group(uses: readonly PromoUse[], qtyOf: (key: string) => string): PromoSum[] {
  return [...new Set(uses.map((u) => u.program_id))].map((id) => {
    const mine = uses.filter((u) => u.program_id === id), [first] = mine;
    const gifts = [...new Set(mine.filter((u) => u.gift).map((u) => u.line_key))];
    return { program_id: id, code: first!.code, name: first!.name, via_coupon: mine.some((u) => u.via_coupon), discount: sum(mine.map((u) => u.discount)), gifts: sumQty(gifts.map(qtyOf)) };
  });
}
const qtyIn = (d: Of) => (key: string) => d.lines.find((l) => l.line_key === key)?.qty ?? '0';
/** Các chương trình của đơn: tổng giảm và số quà. */
export const promosOf = (d: Of): PromoSum[] => group(d.promotions, qtyIn(d));
/** Khoản giảm của từng chương trình ở một dòng. */
export const lineDiscounts = (d: Of, lineKey: string): PromoSum[] => group(d.promotions.filter((u) => u.line_key === lineKey), qtyIn(d)).filter((p) => sign(p.discount) > 0);
