// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 10:06 PM Johnny Chu - Chu Hoàng Anh] L4-TON-VUNG — MODEL hộp Tồn cửa hàng cùng vùng: hợp đồng kiot.stock.nearby.
import type { KeyedCall } from '../http';

export interface NearbyItem { item_id: string; sku: string; name: string; unit: string }
export interface Nearby { region: string | null; shops: { chi_nhanh: string; name: string; qty: string }[] }
export const loadNearby = (call: KeyedCall, quay: string, item_id: string): Promise<Nearby> => call('kiot.stock.nearby', { quay, item_id }, { timeoutMs: 15_000 });
