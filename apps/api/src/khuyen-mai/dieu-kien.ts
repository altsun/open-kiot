// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 06:22 PM Johnny Chu - Chu Hoàng Anh] L2-KM5 — điều kiện cần đọc CSDL của chương trình khuyến mại: lô dự kiến xuất của từng dòng, kiểm lại lô lúc chốt đơn, thông tin khách bắt buộc.
import { sql } from 'kysely';
import { Errors } from '@bizcity/platform/core/errors';
import { CUSTOMER_FIELD_LABEL, fromScaled, lotMatches, missingCustomer, projectLots, shareLots, toScaled, type CustomerField, type LineLot, type LotQty, type PromoOutcome, type PromoUse, type Quote } from '@open-kiot/retail-kernel';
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

// [2026-12-27 07:35 PM Johnny Chu - Chu Hoàng Anh] L2-KM5 — kho xuất đúng lô đã tính khuyến mại, kể cả dòng bị tách món rẻ nhất và đơn đổi hàng (hàng vừa trả về kho sau lúc tính)
/** Lô của từng dòng trên đơn sau khuyến mại: món rẻ nhất tách ra dùng tiếp lô của dòng gốc, lô được giảm giá ở lại phần còn bán. */
export function soldLots(lots: ReadonlyMap<string, readonly LineLot[]>, base: Quote, o: PromoOutcome, uses: readonly PromoUse[], date: string): Map<string, LineLot[]> {
  const cut = new Map(uses.filter((u) => u.giftKey !== '').map((u) => [u.giftKey, u])), out = new Map<string, LineLot[]>();
  for (const l of base.lines) {
    const mine = lots.get(l.lineKey);
    if (!mine) continue;
    const off = o.gifts.flatMap((g) => (g.sourceLineKey === l.lineKey ? cut.get(g.key) ?? [] : [])), filters = (o.lotParts ?? []).filter((x) => x.lineKey === l.lineKey).map((x) => x.filter);
    const left = fromScaled(off.reduce((t, u) => t - toScaled(u.qtyBase, 4), toScaled(l.qtyBase, 4)), 4);
    for (const [k, v] of shareLots(mine, [{ key: l.lineKey, qtyBase: left }, ...off.map((u) => ({ key: u.lineKey, qtyBase: u.qtyBase }))], (x) => filters.some((f) => lotMatches(x, f, date)))) if (v.length) out.set(k, v);
  }
  return out;
}
export const lotsToTake = (lots: ReadonlyMap<string, readonly LineLot[]>): Map<string, LotQty[]> => new Map([...lots].map(([k, v]) => [k, v.map((x) => ({ lotId: x.lotId!, qty: x.qty }))]));

/** Đã trừ kho xong: lô đã tính khuyến mại mà kho không xuất đủ cho dòng đó (đơn khác vừa lấy mất) thì từ chối cả đơn. */
export async function assertLots(tx: Tx, t: string, docRef: string, lots: ReadonlyMap<string, readonly LineLot[]>): Promise<void> {
  if (!lots.size) return;
  const { rows } = await sql<{ k: string; lot: string; q: string }>`SELECT m.source_line_key AS k, x.lot_id::text AS lot, (-x.qty_base)::text AS q FROM kiot_lot_move x JOIN kiot_stock_move m ON m.id = x.move_id
    WHERE x.tenant_id = ${t}::bigint AND x.doc_ref = ${docRef} AND m.reason = 'sale'`.execute(tx);
  const took = new Map(rows.map((r) => [`${r.k}|${r.lot}`, toScaled(r.q, 4)]));
  for (const [k, want] of lots) if (want.some((x) => (took.get(`${k}|${x.lotId}`) ?? 0n) < toScaled(x.qty, 4))) throw Errors.conflict('Lô hàng của chương trình khuyến mại vừa đổi: báo giá lại', { code: 'PROMO_CHANGED', line_key: k });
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
