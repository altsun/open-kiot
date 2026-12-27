// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer kernel
// [2026-12-27 06:37 PM Johnny Chu - Chu Hoàng Anh] P5-KG — khung giờ được ra đơn (open-pos@104b3075:includes/class-tgs-pos-sale-guard.php:44-93; react/packages/pos-core/src/saleWindow.ts). Mặc định 06:30 → 22:15.
export interface SaleWindow { open: string; close: string }
export const DEFAULT_SALE_WINDOW: Readonly<SaleWindow> = Object.freeze({ open: '06:30', close: '22:15' });

/** "6:5", "06:05:00" ⇒ "06:05"; sai định dạng ⇒ "". */
export function normTime(t: string): string {
  const m = /^\s*(\d{1,2}):(\d{1,2})/.exec(t);
  return m && Number(m[1]) <= 23 && Number(m[2]) <= 59 ? `${m[1]!.padStart(2, '0')}:${m[2]!.padStart(2, '0')}` : '';
}
/** `now` dạng HH:MM. Giờ mở tính vào, giờ đóng không tính. Đóng nhỏ hơn mở là qua đêm; hai giờ bằng nhau là cả ngày. */
export function inSaleWindow(now: string, w: SaleWindow): boolean {
  if (w.open === w.close) return true;
  return w.open < w.close ? now >= w.open && now < w.close : now >= w.open || now < w.close;
}
