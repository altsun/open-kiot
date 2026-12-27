// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 02:10 AM Johnny Chu - Chu Hoàng Anh] L1-SO-LE — MODEL mục Bán số lẻ: công tắc của cửa hàng và ĐVT được bán số lẻ.
import { newId, type KeyedCall } from '../http';

export interface DecimalUnit { item_id: string; sku: string; name: string; unit: string; ratio: string; allowed: boolean }
export interface DecimalPage { on: boolean; items: DecimalUnit[]; total: number; page: number; size: number }
export const PER_PAGE = 50;
export const decimalQtyApi = (call: KeyedCall) => {
  const set = (body: Record<string, unknown>) => call('kiot.decimal-qty.set', body, { key: newId(), timeoutMs: 20_000 });
  return {
    /** Không gõ gì ⇒ chỉ các ĐVT đã đánh dấu. */
    list: (q: string, page: number): Promise<DecimalPage> => call('kiot.decimal-qty.get', { q: q.trim(), page, size: PER_PAGE }, { timeoutMs: 10_000 }) as Promise<DecimalPage>,
    turn: (on: boolean, reason: string) => set({ on, reason: reason.trim() }),
    mark: ({ item_id, unit }: DecimalUnit, on: boolean) => set({ [on ? 'add' : 'remove']: [{ item_id, unit }] }),
  };
};
