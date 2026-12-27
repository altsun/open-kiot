// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 11:54 AM Johnny Chu - Chu Hoàng Anh] L1-BILL — CONTROLLER bill của đơn vừa chốt: đọc lại đơn đã lưu để in cùng nội dung với in lại; đọc không được thì in từ biên nhận xác nhận.
import { useEffect, useMemo, useRef, useState } from 'react';
import type { OrderDetail, OrdersApi } from '../../model/orders/api';
import { buildBill, type BillModel } from '../../model/print/bill';
import type { Identity, Receipt } from '../../model/sale/api';
import { printBill } from './print-bill';

/** Tên thu ngân chỉ ghi khi chắc chắn: đơn do chính người đang đăng nhập lập (máy chủ mới trả mã người, chưa trả tên). */
export const cashierOf = (o: Partial<Pick<OrderDetail, 'created_by'>>, who: Identity | null): string | undefined =>
  (who && (o.created_by === undefined || o.created_by === `user:${who.userId}`) ? who.userName : undefined);

export function useBill(api: OrdersApi, receipt: Receipt | null, who: Identity | null, counter: string | undefined) {
  const [got, setGot] = useState<{ id: string; detail: OrderDetail | null } | null>(null);
  const asked = useRef(false);
  const id = receipt?.sale_id;
  useEffect(() => {
    if (!id) return;
    let off = false;
    asked.current = false;
    api.detail(id).then((detail) => { if (!off) setGot({ id, detail }); }, () => { if (!off) setGot({ id, detail: null }); });
    return () => { off = true; };
  }, [api, id]);
  const ready = got && got.id === id ? got : null;
  const bill = useMemo<BillModel | null>(() => {
    const o = ready && (ready.detail ?? receipt);
    return o ? buildBill(o, { store: who?.tenantName ?? '', counter, cashier: cashierOf(ready?.detail ?? {}, who) }) : null;
  }, [ready, receipt, who, counter]);
  // Bấm P trước khi đọc xong đơn: nhớ lại, có bill thì in, không bắt thu ngân bấm lần nữa.
  useEffect(() => { if (bill && asked.current) { asked.current = false; printBill(bill); } }, [bill]);
  return { bill, print: () => { if (bill) printBill(bill); else asked.current = true; } };
}
