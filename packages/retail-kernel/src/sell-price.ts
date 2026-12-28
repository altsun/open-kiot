// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer kernel
// [2026-12-28 04:06 AM Johnny Chu - Chu Hoàng Anh] L1-KHONG-GIA — mã không gửi thuế không cần giá (open-pos@104b3075:react/src/features/cart/stockGuard.ts:13)
import { SCALE, fromScaled, toScaled } from './decimal.js';
import { findUnit } from './price-list.js';
import { unitPriceOf, type SaleItem } from './quote.js';

/** Giá để lập dòng bán: mã không gửi thuế chưa khai giá thì 0đ; hàng gửi thuế chưa khai giá ⇒ null (không bán). */
export function sellPriceOf(item: Pick<SaleItem, 'isMain' | 'units' | 'shopPrices' | 'companyPrices' | 'sendTax'>, unit: string): string | null {
  return unitPriceOf(item, unit) ?? (item.sendTax === false && findUnit(item.units, unit) ? fromScaled(0n, SCALE.money) : null);
}
/** Giá hiện ở quầy: như sellPriceOf, nhưng hàng gửi thuế khai giá 0 cũng coi là chưa có giá nên quầy không thêm vào giỏ. */
export function counterPriceOf(item: Parameters<typeof sellPriceOf>[0], unit: string): string | null {
  const price = sellPriceOf(item, unit);
  return price !== null && item.sendTax !== false && toScaled(price, SCALE.money) <= 0n ? null : price;
}
