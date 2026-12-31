// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 10:21 PM Johnny Chu - Chu Hoàng Anh] L1-MAT-MANG-1 — MODEL thuần: việc không làm được khi bán dự phòng (POS-UIA-236).
import type { CartTab } from '../sale/cart';

export type OfflineBlock = 'exchange' | 'debt' | 'ship' | 'redeem' | 'voucher' | 'qr';
export interface OfflineAsk { tab: Pick<CartTab, 'exchange' | 'redeem' | 'vouchers'>; ship: string; debt?: string; methods: readonly string[] }
/** Việc đầu tiên phải bỏ trước khi bán; null = bán được. */
export function offlineBlock({ tab, ship, debt = '0', methods }: OfflineAsk): OfflineBlock | null {
  if (tab.exchange) return 'exchange';
  if (Number(debt) > 0) return 'debt';
  if (Number(ship) > 0) return 'ship';
  if (tab.redeem?.length) return 'redeem';
  if (tab.vouchers?.length || methods.includes('VOUCHER')) return 'voucher';
  return methods.includes('QR') ? 'qr' : null;
}
