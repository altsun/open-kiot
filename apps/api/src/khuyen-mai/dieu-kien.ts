// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 06:22 PM Johnny Chu - Chu Hoàng Anh] L2-KM5 — điều kiện cần đọc CSDL của chương trình khuyến mại: lô dự kiến xuất của từng dòng, kiểm lại lô lúc chốt đơn, thông tin khách bắt buộc.
import { sql } from 'kysely';
import { Errors } from '@bizcity/platform/core/errors';
import { CUSTOMER_FIELD_LABEL, missingCustomer, projectLots, type CustomerField, type LineLot, type Quote } from '@open-kiot/retail-kernel';
import { profiles } from '../ban-hang/ho-so-khach.js';
import type { Tx } from '../ban-hang/nap.js';
import { tonLo } from '../ton-kho/lo.js';

/** Lô dự kiến xuất của các dòng có mặt hàng thuộc chương trình theo lô. */
export async function lineLots(tx: Tx, t: string, kho: string, date: string, items: readonly string[], base: Quote): Promise<Map<string, LineLot[]>> {
  const inCart = items.filter((i) => base.lines.some((l) => l.itemId === i));
  if (!inCart.length) return new Map();
  const stock = new Map(await Promise.all(inCart.map(async (i) => [i, await tonLo(tx, t, kho, i)] as const)));
  return projectLots(base.lines.map((l) => ({ key: l.lineKey, itemId: l.itemId, qtyBase: l.qtyBase })), stock, date);
}

/** Đã trừ kho xong: dòng nào kho lấy lô khác với lô đã tính khuyến mại (đơn khác vừa lấy mất) thì từ chối cả đơn. Dòng bị tách món rẻ nhất có số lượng khác nên không so. */
export async function assertLots(tx: Tx, t: string, docRef: string, lots: ReadonlyMap<string, readonly LineLot[]>, base: Quote, sold: Quote): Promise<void> {
  const qty = new Map(sold.lines.map((l) => [l.lineKey, l.qtyBase])), want = base.lines.filter((l) => lots.has(l.lineKey) && qty.get(l.lineKey) === l.qtyBase);
  if (!want.length) return;
  const { rows } = await sql<{ k: string; lot: string; exp: string | null; q: string }>`SELECT m.source_line_key AS k, l.lot_no AS lot, to_char(l.exp_date, 'YYYY-MM-DD') AS exp, (-x.qty_base)::text AS q
    FROM kiot_lot_move x JOIN kiot_stock_move m ON m.id = x.move_id JOIN kiot_lot l ON l.id = x.lot_id
    WHERE x.tenant_id = ${t}::bigint AND x.doc_ref = ${docRef} AND m.reason = 'sale'`.execute(tx);
  const key = (l: { lot: string; exp: string | null; q: string }) => `${l.lot}|${l.exp ?? ''}|${Number(l.q)}`;
  for (const l of want) {
    const got = rows.filter((r) => r.k === l.lineKey).map(key).sort().join(), planned = lots.get(l.lineKey)!.map((x) => key({ lot: x.lotNo, exp: x.expDate, q: x.qty })).sort().join();
    if (got !== planned) throw Errors.conflict('Lô hàng của chương trình khuyến mại vừa đổi: báo giá lại', { code: 'PROMO_CHANGED', line_key: l.lineKey });
  }
}

export interface BuyerInput { code: string | undefined; name: string; phone: string }
export interface NeedCustomer { program_id: string; code: string; fields: CustomerField[]; text: string }
/** Chương trình đang áp mà khách trên đơn còn thiếu thông tin bắt buộc. */
export async function needCustomer(tx: Tx, t: string, applied: readonly { programId: string; code: string }[], required: ReadonlyMap<string, readonly CustomerField[]>, b: BuyerInput): Promise<NeedCustomer[]> {
  const mine = applied.filter((a) => required.get(a.programId)?.length);
  if (!mine.length) return [];
  const p = b.code === undefined ? null : (await sql<Record<CustomerField, string | null>>`SELECT * FROM (${profiles(t)}) c WHERE code = ${b.code}`.execute(tx)).rows[0];
  const c = b.code === undefined ? null : p ?? { name: b.name, phone: b.phone };
  return mine.flatMap((a) => {
    const fields = missingCustomer(required.get(a.programId)!, c);
    return fields.length ? [{ program_id: a.programId, code: a.code, fields, text: `Chương trình ${a.code} cần ${fields.map((f) => CUSTOMER_FIELD_LABEL[f]).join(', ')} của khách: chọn hoặc bổ sung khách rồi thanh toán lại` }] : [];
  });
}
export function assertCustomer(need: readonly NeedCustomer[]): void {
  if (need.length) throw Errors.validation(need[0]!.text, { code: 'PROMO_NEED_CUSTOMER', programs: need });
}
