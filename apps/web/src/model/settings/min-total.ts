// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 06:53 PM Johnny Chu - Chu Hoàng Anh] P5-TT — MODEL tổng đơn tối thiểu: hợp đồng API, đọc ô nhập.
import { newId, type KeyedCall } from '../http';

/** "1.000" hay "1000" ⇒ 1000; ngoài 0 tới 1.000.000 hoặc không phải số ⇒ null. */
export function readMin(text: string): number | null {
  const s = text.trim().replace(/[.,\s](?=\d{3}(\D|$))/g, ''), n = Number(s);
  return /^\d+$/.test(s) && n <= 1_000_000 ? n : null;
}
export const minTotalApi = (call: KeyedCall) => ({
  get: async (): Promise<number> => ((await call('kiot.min-total.get', {}, { timeoutMs: 10_000 })) as { min_total: number }).min_total,
  save: async (min_total: number): Promise<number> => ((await call('kiot.min-total.set', { min_total }, { key: newId(), timeoutMs: 20_000 })) as { min_total: number }).min_total,
});
