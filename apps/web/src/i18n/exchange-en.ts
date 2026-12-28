// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 02:58 PM Johnny Chu - Chu Hoàng Anh] L1-DOI — exchange strings, English (same keys as exchange-vi.ts).
import type { exchangeVi } from './exchange-vi';

export const exchangeEn: Record<keyof typeof exchangeVi, string> = {
  exchange: 'Exchange',
  exchange_tag: 'Exchange',
  exchange_for: 'Exchanging goods from {no} · less {amount}',
  exchange_drop: 'Drop the return',
  exchange_drop_title: 'Drop the return and go back to a normal sale',
  exchange_started: 'Exchange: pick the new goods; {amount} for the returned goods comes off at payment.',
  exchange_full: 'All 10 tabs are in use, so the exchange for {no} was not opened. Close one and press Exchange again.',
  exchange_no_qr: 'Exchange: collect the difference in cash or with several methods.',
  exchange_back: 'Return {no}',
  exchange_approved: 'Exchanged under an approved request.', exchange_redo: 'Press Drop the return, reopen the return of the original sale and start again.',
  exchange_new: 'New goods',
  exchange_due: 'Customer pays',
  exchange_low: 'The new goods do not cover the return yet. Add more, or press "Drop the return".',
  blocked_exchange_low: 'New goods must be worth at least the returned goods.',
  exchange_need_qty: 'Choose the goods the customer returns.',
  exchange_need_reason: 'Enter the reason for the exchange.',
  exchange_done: 'Exchange: return {no}, less',
  'err.EXCHANGE_LOWER': 'New goods must be worth at least the returned goods',
  'err.EXCHANGE_LOWER.hint': 'Add more goods, or press "Drop the return".',
  'err.EXCHANGE_NO_QR': 'Exchange: collect the difference in cash or with several methods',
  'err.EXCHANGE_NO_QR_WAIT': 'Exchange: the transfer must be received before the order is saved',
  'err.EXCHANGE_CUSTOMER': 'The new order must keep the customer of the original order',
};
