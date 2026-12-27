// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 02:23 AM Johnny Chu - Chu Hoàng Anh] L1-DONG-GIO — CONTROLLER mặt hàng chưa khai thuế trong hoá đơn đang mở. Máy chủ từ chối báo giá chỉ nêu một dòng và không nói vì thuế hay vì ngừng bán, nên hỏi lại số mới nhất của cả giỏ. ADAPT open-pos@104b3075:react/src/features/sale/parts/SalePaymentSummary.tsx:106.
import { useEffect, useState } from 'react';
import type { SaleApi } from '../../model/sale/api';
import { errorCode } from '../../model/sale/attempt';
import type { CartTab } from '../../model/sale/cart';
import type { QuoteState } from './useQuote';

const NONE: ReadonlySet<string> = new Set();
export function useUntaxed(api: SaleApi, quay: string | null, tab: CartTab, quote: QuoteState): ReadonlySet<string> {
  const ids = [...new Set(tab.lines.map((l) => l.itemId))].join(','), asked = quay && quote.status === 'error' && errorCode(quote.error) === 'ITEM_NOT_SELLABLE' ? ids : '';
  const [got, setGot] = useState<{ ids: string; items: ReadonlySet<string> } | null>(null);
  useEffect(() => {
    if (!asked || !quay) return;
    let off = false;
    api.itemsNow(quay, asked.split(',')).then((r) => { if (!off) setGot({ ids: asked, items: new Set(r.filter((x) => x.tax_code === null).map((x) => x.item_id)) }); }, () => undefined); // không hỏi được thì câu lỗi báo giá vẫn đứng đó
    return () => { off = true; };
  }, [api, quay, asked]);
  return asked && got?.ids === asked ? got.items : NONE;
}
