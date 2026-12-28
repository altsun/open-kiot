// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 03:27 AM Johnny Chu - Chu Hoàng Anh] L2-KM-MAN — CONTROLLER tên và ĐVT của các mặt hàng đang khai trong một luật khuyến mại.
import { useMemo } from 'react';
import type { KeyedCall } from '../../model/http';
import { saleApi } from '../../model/sale/api';
import type { FoundItem } from '../../model/sale/cart';
import { useLoaded } from '../useLoaded';

export function useItems(call: KeyedCall, quay: string, ids: readonly string[]): Record<string, FoundItem> {
  const api = useMemo(() => saleApi(call), [call]), want = [...new Set(ids)].sort(), { got } = useLoaded<FoundItem[]>(want.length ? JSON.stringify(['hang-km', quay, want]) : null, () => api.itemsNow(quay, want));
  return Object.fromEntries((got && 'data' in got ? got.data : []).map((x) => [x.item_id, x]));
}
