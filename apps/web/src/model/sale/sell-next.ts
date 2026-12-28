// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 03:51 AM Johnny Chu - Chu Hoàng Anh] L1-DOI-CHIEU — bán tiếp cho khách của một đơn: tra lại hồ sơ theo SĐT để có MST, địa chỉ, ngày sinh mới nhất. ADAPT open-pos@104b3075:react/src/features/sale/sellNext.ts
import type { Customer } from '../customers/api';
import { cartCustomerOf, type CartCustomer } from './customer';

/** found: có hồ sơ; new: chưa có, dùng tạm tên và SĐT trên đơn; unsure: không tra được, cũng dùng tạm. */
export interface NextBuyer { how: 'found' | 'new' | 'unsure'; who: CartCustomer }

export async function nextBuyer(onSale: CartCustomer, search: (phone: string) => Promise<readonly Customer[]>): Promise<NextBuyer> {
  try {
    const hit = (await search(onSale.phone)).find((c) => c.phone === onSale.phone || c.code === onSale.phone || (onSale.code !== undefined && c.code === onSale.code));
    return hit ? { how: 'found', who: cartCustomerOf(hit) } : { how: 'new', who: onSale };
  } catch { return { how: 'unsure', who: onSale }; } // nuot-loi: màn báo "không tra được hồ sơ", đơn vẫn bán được với tên và SĐT trên đơn cũ
}
