// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 11:08 AM Johnny Chu - Chu Hoàng Anh] P3-2 — CONTROLLER báo giá: mỗi lần giỏ đổi hỏi kiot.sale.quote; chỉ nhận trả lời của đúng giỏ đang hiện (trả lời cũ về muộn bị bỏ).
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { Quote, QuoteAsk, SaleApi } from '../../model/sale/api';
import { saleLines } from '../../model/sale/attempt';
import type { CartTab } from '../../model/sale/cart';
import { partnerFields } from '../../model/sale/customer';
import { redeemFields } from '../../model/sale/points';
import { quoteAsk } from '../../model/sale/promo';
import { voucherFields } from '../../model/sale/vouchers';

export type QuoteState =
  | { status: 'empty' }
  | { status: 'loading'; last?: Quote }
  | { status: 'ok'; quote: Quote }
  | { status: 'error'; error: unknown };

export function useQuote(api: SaleApi, quay: string | null, tab: CartTab, source?: string): { quote: QuoteState; requote: () => void } {
  const [turn, setTurn] = useState(0);
  const [got, setGot] = useState<{ sig: string; quote?: Quote; error?: unknown } | null>(null);
  const ask = useMemo<QuoteAsk | null>(() => {
    if (!quay || tab.lines.length === 0) return null;
    const promo = quoteAsk(tab);
    return { quay, lines: saleLines(tab), promo, ...redeemFields(tab), ...voucherFields(tab), ...partnerFields(tab.customer), ...(source ? { source } : {}) };
  }, [quay, tab, source]);
  const sig = ask ? JSON.stringify([turn, tab.id, ask]) : '';
  useEffect(() => {
    if (!sig || !ask) return;
    let off = false;
    const timer = setTimeout(() => {
      api.quote(ask).then((quote) => { if (!off) setGot({ sig, quote }); }, (error: unknown) => { if (!off) setGot({ sig, error }); });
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
