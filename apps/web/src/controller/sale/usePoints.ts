// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 06:35 PM Johnny Chu - Chu Hoàng Anh] L1-DIEM — CONTROLLER điểm thành viên của hoá đơn đang mở: sổ điểm của khách, điểm đơn này sẽ tích, quà đang chọn, dùng voucher đổi điểm như mã giảm giá. ADAPT open-pos@104b3075:react/src/features/loyalty/useTabLoyalty.ts (Kiot lấy cả phần tính từ báo giá).
import { useState } from 'react';
import type { CustomersApi } from '../../model/customers/api';
import type { CartTab } from '../../model/sale/cart';
import { sign } from '../../model/sale/money';
import { enough, leftAfter, pickedOf, setRedeem, toggleRedeem, type PointAccount } from '../../model/sale/points';
import { addCoupon, pickOf } from '../../model/sale/promo';
import { useLoaded } from '../useLoaded';
import type { CartHandle } from './useCart';
import type { QuoteState } from './useQuote';

/** `code`: mã để hỏi sổ điểm, trống với khách lẻ và khách chưa có mã. `sold`: đơn vừa chốt, điểm có thể đã đổi. */
export function usePoints(api: CustomersApi, cart: CartHandle, tab: CartTab, quote: QuoteState, code: string | null, sold: string | null) {
  const [sheetOf, setSheetOf] = useState<string | null>(null);
  const [turn, setTurn] = useState(0);
  const { got, busy } = useLoaded<PointAccount>(code ? JSON.stringify([code, sold, turn]) : null, () => api.points(code!));
  const account = got && 'data' in got ? got.data : null;
  const q = quote.status === 'ok' ? quote.quote : quote.status === 'loading' ? quote.last : undefined;
  const earn = q?.points && q.points.earn > 0 ? q.points : null, redeem = q?.redeem ?? null;
  const choices = redeem?.choices ?? [], keys = pickedOf(tab), picked = choices.filter((c) => keys.includes(c.key));
  const have = redeem?.available ?? account?.available ?? '0', left = leftAfter(have, picked);
  return {
    account, busy, earn, choices, picked, keys, have, left, voucher: redeem?.voucher ?? null, failed: got !== null && 'error' in got,
    label: account?.label ?? q?.points?.label ?? '',
    /** Phần đã chọn mà máy chủ không nhận: báo ra, không bỏ lặng. */
    problems: keys.length && quote.status === 'ok' ? redeem?.problems ?? [] : [],
    /** Số quà đủ điểm để đổi. */
    affordable: choices.filter((c) => c.can_redeem).length,
    /** Có gì để hiện không: chương trình điểm đang tắt và khách không còn điểm thì thôi. */
    any: earn !== null || choices.length > 0 || keys.length > 0 || (account !== null && (account.enabled || sign(account.available) > 0 || account.vouchers.length > 0)),
    can: (key: string) => { const c = choices.find((x) => x.key === key); return keys.includes(key) || (c !== undefined && quote.status === 'ok' && c.can_redeem && enough(c.points, left)); },
    toggle: (key: string) => cart.apply((s) => toggleRedeem(s, tab.id, key)),
    clear: () => cart.apply((s) => setRedeem(s, tab.id, [])),
    inUse: (v: string) => pickOf(tab).coupons.includes(v.toUpperCase()),
    use: (v: string) => cart.apply((s) => addCoupon(s, tab.id, v)),
    open: sheetOf === tab.id, openSheet: () => setSheetOf(tab.id), closeSheet: () => setSheetOf(null), reload: () => setTurn((n) => n + 1),
  };
}
export type Points = ReturnType<typeof usePoints>;
