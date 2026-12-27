// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 02:55 PM Johnny Chu - Chu Hoàng Anh] L1-DOI — CONTROLLER đổi hàng ở màn bán: giỏ nạp xong mới mở hoá đơn đổi (ReturnDialog.tsx hydrateCart của OpenPOS), tiền khách còn phải trả, bỏ phần hoàn.
import { useEffect } from 'react';
import { MAX_TABS, type CartTab } from '../../model/sale/cart';
import { dropExchange, dueOf, startExchange, takeOver, tooLow } from '../../model/sale/exchange';
import type { QuoteState } from './useQuote';
import type { CartHandle } from './useCart';

export function useExchange(cart: CartHandle, quay: string | null, tab: CartTab, quote: QuoteState, say: (x: { kind: 'exchange' | 'exchange_full'; no: string; refund: string }) => void) {
  const { phase, current, apply } = cart;
  useEffect(() => {
    if (phase !== 'ready' || !quay) return;
    const x = takeOver(quay);
    if (!x) return;
    const full = current().tabs.length >= MAX_TABS;
    if (!full) apply((s, e) => startExchange(s, x, e));
    say({ kind: full ? 'exchange_full' : 'exchange', no: x.part.sale_no, refund: x.credit });
  }, [phase, quay, current, apply, say]);
  const total = quote.status === 'ok' ? quote.quote.totals.total : null;
  return {
    exchange: tab.exchange,
    /** Khách phải trả: tổng đơn, trừ tiền hàng trả nếu là hoá đơn đổi. */
    due: total === null ? null : dueOf(total, tab.exchange),
    low: total !== null && tooLow(total, tab.exchange),
    dropExchange: () => { apply((s) => dropExchange(s, tab.id)); },
  };
}
