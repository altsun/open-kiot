// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 06:17 PM Johnny Chu - Chu Hoàng Anh] L2-KHO-QUA-BAN — MODEL kho quà ở màn bán: số quà còn thiếu, kiểm số chuyển, đọc tồn và chuyển từ kho bán sang kho quà. PORT open-pos@104b3075:react/src/features/promotions/{giftTransfer,promoTable}.ts.
import { divRound, fromScaled, SCALE, toScaled } from '@open-kiot/retail-kernel';
import type { KeyedCall } from '../http';
import type { PromoRow } from './promo';

export interface GiftStockItem { item_id: string; sku: string; name: string; unit: string; sale_qty: string; gift_qty: string }
/** `gift_kho` null = chi nhánh không có kho quà riêng, quà trừ kho bán. `issue` khác rỗng = kho quà khai sai. Tồn theo ĐVT nhỏ nhất. */
export interface GiftStock { sale_kho: string; gift_kho: string | null; issue: string; items: GiftStockItem[] }

/** Số quà còn thiếu ở kho quà theo ĐVT nhỏ nhất, làm tròn lên; null = đủ, không phải dòng quà, hoặc chưa biết tồn. Tồn âm tính như 0. */
export function giftShort(r: Pick<PromoRow, 'type' | 'gift_qty' | 'gift_stock' | 'gift_ratio' | 'item_id'>): string | null {
  if (r.type !== 'gift' || r.gift_stock == null || !r.item_id) return null;
  const have = toScaled(r.gift_stock, SCALE.qty), less = toScaled(r.gift_qty, SCALE.qty) - (have > 0n ? have : 0n);
  if (less <= 0n) return null;
  const base = divRound(less * toScaled(r.gift_ratio ?? '1', SCALE.ratio), 10n ** BigInt(SCALE.ratio)), one = 10n ** BigInt(SCALE.qty);
  return fromScaled(((base + one - 1n) / one) * one, SCALE.qty);
}
/** `qty`: đã đọc từ ô nhập (null = đọc không ra). Trả khoá câu lỗi. */
export function transferProblem(qty: string | null, sale: string | undefined): 'gs_qty' | 'gs_over' | null {
  if (qty === null || toScaled(qty, SCALE.qty) <= 0n) return 'gs_qty';
  return sale !== undefined && toScaled(qty, SCALE.qty) > toScaled(sale, SCALE.qty) ? 'gs_over' : null;
}

export const giftStockApi = (call: KeyedCall) => ({
  get: (quay: string, ids: readonly string[]): Promise<GiftStock> => call('kiot.gift-stock.get', { quay, ids: ids.join(',') }, { timeoutMs: 10_000 }),
  transfer: (i: { quay: string; item_id: string; qty: string; note: string }, key: string): Promise<{ transfer_no: string }> => call('kiot.gift-stock.transfer', i, { key, timeoutMs: 20_000 }),
});
export type GiftStockApi = ReturnType<typeof giftStockApi>;
