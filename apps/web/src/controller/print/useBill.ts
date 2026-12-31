// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 11:54 AM Johnny Chu - Chu Hoàng Anh] L1-BILL — CONTROLLER bill của đơn vừa chốt: đọc lại đơn đã lưu để in cùng nội dung với in lại; đọc không được thì in từ biên nhận xác nhận.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { newId } from '../../model/http';
import type { OrderDetail, OrdersApi } from '../../model/orders/api';
import { buildBills, type BillModel } from '../../model/print/bill';
import type { Identity, Receipt } from '../../model/sale/api';
import { billShop } from '../../model/print/shop';
import { printBill } from './print-bill';
import { printJobs } from './print-jobs';
import { useShopInfo } from './shop-info'; // P5-TC

/** Tên người lập đơn do máy chủ lưu; chưa đọc lại được đơn vừa chốt thì là người đang đăng nhập. Đơn cũ không có tên thì bỏ trống. */
export const cashierOf = (o: Partial<Pick<OrderDetail, 'created_by' | 'created_by_name'>>, who: Identity | null): string | undefined =>
  o.created_by_name || (who && (o.created_by === undefined || o.created_by === `user:${who.userId}`) ? who.userName : undefined);

/** Lệnh in bill sau bán của máy này. */
export const bills = printJobs(printBill);

export function useBill(api: OrdersApi, receipt: Receipt | null, who: Identity | null, counter: string | undefined) {
  const [got, setGot] = useState<{ id: string; detail: OrderDetail | null } | null>(null);
  const reading = useRef<{ id: string; detail: Promise<OrderDetail | null> } | null>(null);
  const shop = useShopInfo();
  const id = receipt?.sale_id;
  /** Mỗi đơn đọc lại một lần, xem trước và in dùng chung; đọc không được thì null. */
  const read = (saleId: string) => { if (reading.current?.id !== saleId) reading.current = { id: saleId, detail: receipt?.offline ? Promise.resolve(null) : api.detail(saleId).catch(() => null) }; return reading.current.detail; };
  useEffect(() => {
    if (!id) return;
    let off = false;
    void read(id).then((detail) => { if (!off) setGot({ id, detail }); });
    return () => { off = true; };
  }, [api, id]); // eslint-disable-line react-hooks/exhaustive-deps -- read chỉ dựa vào api và id
  const build = useCallback((detail: OrderDetail | null, r: Receipt) => buildBills(detail ?? r, { ...billShop(shop, r.quay, who?.tenantName), counter, cashier: cashierOf(detail ?? {}, who) }), [who, counter, shop]);
  const bill = useMemo<BillModel[] | null>(() => (receipt && got && got.id === receipt.sale_id ? build(got.detail, receipt) : null), [got, receipt, build]);
  return {
    bill,
    /** Bấm trước khi đọc xong đơn thì chờ rồi in, kể cả khi hộp kết quả đã đóng hay đơn sau đã mở. */
    print: () => { if (receipt) void bills.run({ id: receipt.sale_id, no: receipt.sale_no, make: async () => build(await read(receipt.sale_id), receipt), done: () => { if (!receipt.offline) void api.printed(receipt.sale_id, newId()); } }); },
  };
}
