// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 11:08 AM Johnny Chu - Chu Hoàng Anh] P3-2 — CONTROLLER báo giá: mỗi lần giỏ đổi hỏi kiot.sale.quote; chỉ nhận trả lời của đúng giỏ đang hiện (trả lời cũ về muộn bị bỏ).
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { Quote, SaleApi } from '../../model/sale/api';
import { saleLines } from '../../model/sale/attempt';
import type { CartTab } from '../../model/sale/cart';

export type QuoteState =
  | { status: 'empty' }
  | { status: 'loading'; last?: Quote }
  | { status: 'ok'; quote: Quote }
  | { status: 'error'; error: unknown };

export function useQuote(api: SaleApi, quay: string | null, tab: CartTab): { quote: QuoteState; requote: () => void } {
  const [turn, setTurn] = useState(0);
  const [got, setGot] = useState<{ sig: string; quote?: Quote; error?: unknown } | null>(null);
  const lines = useMemo(() => saleLines(tab), [tab]);
  const sig = quay && lines.length ? JSON.stringify([quay, turn, tab.id, lines]) : '';
  useEffect(() => {
    if (!sig || !quay) return;
    let off = false;
    const timer = setTimeout(() => {
      api.quote(quay, lines).then((quote) => { if (!off) setGot({ sig, quote }); }, (error: unknown) => { if (!off) setGot({ sig, error }); });
    }, 120);
    return () => { off = true; clearTimeout(timer); };
  }, [sig]); // eslint-disable-line react-hooks/exhaustive-deps -- sig đã gồm quay + dòng hàng
  const requote = useCallback(() => setTurn((n) => n + 1), []);
  let quote: QuoteState;
  if (!sig) quote = { status: 'empty' };
  else if (got?.sig !== sig) quote = { status: 'loading', last: got?.quote };
  else quote = got.quote ? { status: 'ok', quote: got.quote } : { status: 'error', error: got.error };
  return { quote, requote };
}
