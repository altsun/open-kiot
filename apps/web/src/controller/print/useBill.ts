// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 11:54 AM Johnny Chu - Chu Hoàng Anh] L1-BILL — CONTROLLER bill của đơn vừa chốt: đọc lại đơn đã lưu để in cùng nội dung với in lại; đọc không được thì in từ biên nhận xác nhận.
import { useEffect, useMemo, useRef, useState } from 'react';
import type { OrderDetail, OrdersApi } from '../../model/orders/api';
import { buildBills, type BillModel } from '../../model/print/bill';
import type { Identity, Receipt } from '../../model/sale/api';
import { billShop } from '../../model/print/shop';
import { printBill } from './print-bill';
import { useShopInfo } from './shop-info'; // P5-TC

/** Tên người lập đơn do máy chủ lưu; chưa đọc lại được đơn vừa chốt thì là người đang đăng nhập. Đơn cũ không có tên thì bỏ trống. */
export const cashierOf = (o: Partial<Pick<OrderDetail, 'created_by' | 'created_by_name'>>, who: Identity | null): string | undefined =>
  o.created_by_name || (who && (o.created_by === undefined || o.created_by === `user:${who.userId}`) ? who.userName : undefined);

export function useBill(api: OrdersApi, receipt: Receipt | null, who: Identity | null, counter: string | undefined) {
  const [got, setGot] = useState<{ id: string; detail: OrderDetail | null } | null>(null);
  const asked = useRef(false), shop = useShopInfo();
  const id = receipt?.sale_id;
  useEffect(() => {
    if (!id) return;
    let off = false;
    asked.current = false;
    api.detail(id).then((detail) => { if (!off) setGot({ id, detail }); }, () => { if (!off) setGot({ id, detail: null }); });
    return () => { off = true; };
  }, [api, id]);
  const ready = got && got.id === id ? got : null;
  const bill = useMemo<BillModel[] | null>(() => {
    const o = ready && (ready.detail ?? receipt);
    return o ? buildBills(o, { ...billShop(shop, receipt?.quay, who?.tenantName), counter, cashier: cashierOf(ready?.detail ?? {}, who) }) : null;
  }, [ready, receipt, who, counter, shop]);
  // Bấm P trước khi đọc xong đơn: nhớ lại, có bill thì in, không bắt thu ngân bấm lần nữa.
  useEffect(() => { if (bill && asked.current) { asked.current = false; printBill(bill); } }, [bill]);
  return { bill, print: () => { if (bill) printBill(bill); else asked.current = true; } };
}
