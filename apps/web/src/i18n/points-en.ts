// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 06:35 PM Johnny Chu - Chu Hoàng Anh] L1-DIEM — bản tiếng Anh, cùng khoá với points-vi.ts.
export const pointsEn = {
  pt_title: 'Member points', pt_loading: 'Loading member points…', pt_have: 'Has {points} {label}', pt_next: '{points} more to reach {tier}', pt_expiring: '{points} {label} expire on {date}',
  pt_earn: 'This order earns +{points} {label}', pt_times: '×{n} for {tier}', pt_expect: 'This order would earn +{points} {label}', pt_this: 'this order +{points}',
  pt_no_customer: 'No customer chosen — choose a customer (phone) to earn points and redeem gifts.', pt_no_code: 'This customer has no code yet — press "+ Add customer" to see points and redeem gifts.',
  pt_failed: 'Could not load the points of this customer — balance, tier and vouchers are not shown.',
  pt_redeem: 'Redeem ({n} affordable)', pt_redeem_title: 'Redeem points', pt_balance: '{name} has {points} {label} · left after redeeming: {left}', pt_done: 'Done', pt_voucher: 'Voucher for a later purchase',
  pt_picked: 'Redeeming: {names} (−{points} {label})', pt_drop: 'Remove redeemed gifts', pt_gift_row: 'Redeemed with points', pt_use: 'Use', pt_in_use: 'In use', pt_use_of: 'Use voucher {code}', pt_min_order: 'orders from {amount}',
  blocked_redeem: 'A redeemed gift is no longer valid, remove it or choose again',
  'err.POINTS_SHORT': 'Not enough points to redeem', 'err.POINTS_SHORT.hint': 'The order was not created. Remove some redeemed gifts and pay again.',
  'err.VOUCHER_USED': 'The voucher is already used', 'err.VOUCHER_USED.hint': 'The order was not created. Remove the voucher code and pay again.',
} as const;
