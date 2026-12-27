// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 11:15 AM Johnny Chu - Chu Hoàng Anh] P3-2 — MODEL thuần: phím tắt màn bán đúng như OpenPOS (open-pos@104b3075:react/src/features/sale/SaleScreen.tsx:56, payMethod.ts:27): F2 ô tìm hàng; F7 / F8 / F9 chọn hình thức rồi mở thanh toán.
import type { PayChoice } from './split';

export type Command = { do: 'search' } | { do: 'customer' } | { do: 'pay'; choice: PayChoice };
export interface KeyLike { key: string; altKey: boolean; ctrlKey: boolean; metaKey: boolean; repeat?: boolean }

export function commandOf(e: KeyLike): Command | null {
  if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return null;
  switch (e.key) {
    case 'F2': return { do: 'search' };
    case 'F4': return { do: 'customer' };
    case 'F7': return { do: 'pay', choice: 'TM' };
    // Chuyển khoản / QR: màn bán đổi sang QR khi cửa hàng nhận được QR (transferChoice)
    case 'F8': return { do: 'pay', choice: 'CK' };
    case 'F9': return { do: 'pay', choice: 'SPLIT' };
    default: return null;
  }
}
