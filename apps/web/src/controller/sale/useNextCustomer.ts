// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 02:55 PM Johnny Chu - Chu Hoàng Anh] L1-DOI — tách khỏi useSale: bán tiếp từ màn Đơn hàng (theo đơn) hoặc màn Khách hàng (theo mã khách) gắn khách đó; hoá đơn đang chờ xác nhận thì giữ khách cũ (OrdersPage.tsx sellNext của OpenPOS).
import { useEffect } from 'react';
import type { CustomersApi } from '../../model/customers/api';
import type { OrdersApi } from '../../model/orders/api';
import { SALE_HASH } from '../../model/route';
import { activeTab, isLocked, tabById } from '../../model/sale/cart';
import { cartCustomerOf, customerOf, setCustomer } from '../../model/sale/customer';
import type { CartHandle } from './useCart';

export function useNextCustomer(cart: CartHandle, orders: OrdersApi, customers: CustomersApi, nextFor: string | null, nextCode: string | null, busy: (no: string) => void) {
  const { phase, current, apply } = cart;
  useEffect(() => {
    if ((!nextFor && !nextCode) || phase !== 'ready') return;
    let off = false;
    const to = activeTab(current()).id;
    const next = nextFor ? orders.detail(nextFor).then((o) => ({ no: o.sale_no, who: customerOf(o) })) : customers.orders(nextCode!, 1, 1).then((r) => ({ no: r.customer.name, who: cartCustomerOf(r.customer) }));
    next.then((o) => {
      if (off) return;
      const at = tabById(current(), to);
      if (!at || isLocked(at) || at.exchange) busy(o.no);
      else apply((s) => setCustomer(s, o.who, to));
    }, () => undefined).then(() => { if (!off) location.replace(SALE_HASH); });
    return () => { off = true; };
  }, [nextFor, nextCode, phase, orders, customers, current, apply, busy]);
}
