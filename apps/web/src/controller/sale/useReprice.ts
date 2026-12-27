// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 04:16 PM Johnny Chu - Chu Hoàng Anh] L1-QUAY — CONTROLLER câu "Đã cập nhật giá mới" của hoá đơn đang mở; hết khi thêm hàng hoặc sang hoá đơn khác.
import { useCallback, useEffect, useState } from 'react';
import type { CartTab } from '../../model/sale/cart';
import { seePrices } from '../../model/sale/reprice';
import type { CartHandle } from './useCart';
import type { QuoteState } from './useQuote';

export function useReprice(cart: CartHandle, tab: CartTab, quote: QuoteState) {
  const [got, setGot] = useState<{ tabId: string; skus: string[] } | null>(null);
  const { apply } = cart;
  const ok = quote.status === 'ok' ? quote.quote : null;
  useEffect(() => {
    if (!ok) return;
    let skus: string[] = [];
    apply((s) => { const r = seePrices(s, tab.id, ok.lines); skus = r.repriced; return r.state; });
    if (skus.length) setGot({ tabId: tab.id, skus });
  }, [ok, tab.id, apply]);
  return { repriced: got?.tabId === tab.id ? got.skus : [], hideRepriced: useCallback(() => setGot(null), []) };
}
