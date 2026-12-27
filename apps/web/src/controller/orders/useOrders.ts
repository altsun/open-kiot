// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 11:55 AM Johnny Chu - Chu Hoàng Anh] L1-BILL — CONTROLLER màn đơn hàng: tải hết đơn trong khoảng ngày của quầy, mở một đơn theo địa chỉ, in lại bill.
import { useEffect, useMemo, useState } from 'react';
import { todayIso } from '@bizcity/web-shell/date-model';
import type { KeyedCall } from '../../model/http';
import { ordersApi, type OrderDetail, type OrderPage, type OrderState } from '../../model/orders/api';
import { buildBill, type BillModel } from '../../model/print/bill';
import { orderOf } from '../../model/route';
import { saleApi, type Identity } from '../../model/sale/api';
import { cashierOf } from '../print/useBill';
import { printBill } from '../print/print-bill';
import { useCounter } from '../sale/useCounter';

export type Loaded<T> = { data: T } | { error: unknown } | null;

/** Trả lời của lượt hỏi cũ (đổi ngày, đổi quầy, đóng hộp) bị bỏ. */
function useLoaded<T>(key: string | null, load: (stopped: () => boolean) => Promise<T>): { got: Loaded<T>; busy: boolean } {
  const [state, setState] = useState<{ key: string; got: NonNullable<Loaded<T>> } | null>(null);
  useEffect(() => {
    if (!key) return;
    let off = false;
    load(() => off).then((data) => { if (!off) setState({ key, got: { data } }); }, (error: unknown) => { if (!off) setState({ key, got: { error } }); });
    return () => { off = true; };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps -- key đã gồm mọi thứ load dùng
  const got = key && state?.key === key ? state.got : null;
  return { got, busy: key !== null && got === null };
}

export function useOrders(call: KeyedCall, hash: string, known?: Identity) {
  const api = useMemo(() => ordersApi(call), [call]);
  const counter = useCounter(useMemo(() => saleApi(call), [call]), known);
  const [range, setRange] = useState(() => { const d = todayIso(); return { from: d, to: d }; });
  const [state, setState] = useState<OrderState | ''>('');
  /** Hộp chuyển khoản đang mở lại từ chi tiết đơn. */
  const [qrOpen, setQrOpen] = useState<OrderDetail | null>(null);
  const [turn, setTurn] = useState(0);
  const { quay, who } = counter;
  const list = useLoaded<OrderPage>(quay ? JSON.stringify([quay, range, state, turn]) : null, (stopped) => api.list(quay!, range.from, range.to, state, stopped));
  const openId = orderOf(hash);
  const detail = useLoaded<OrderDetail>(openId ? JSON.stringify([openId, turn]) : null, () => api.detail(openId!));
  const order = detail.got && 'data' in detail.got ? detail.got.data : null;
  const bill = useMemo<BillModel | null>(() => (order ? buildBill(order, {
    store: who?.tenantName ?? '', counter: counter.counters?.find((c) => c.code === order.quay)?.name ?? order.quay, cashier: cashierOf(order, who),
  }) : null), [order, who, counter.counters]);
  return {
    api, state, setState, qrOpen, openQr: () => setQrOpen(order),
    canCancel: Boolean(who?.permissions?.includes('kiot:don-huy')),
    /** Rời hộp chuyển khoản: đọc lại đơn và danh sách. */
    leaveQr: () => { setQrOpen(null); setTurn((n) => n + 1); },
    ...counter, range, list, openId, detail: detail.got, bill,
    setRange: (from: string, to: string) => setRange({ from, to }),
    refresh: () => setTurn((n) => n + 1),
    reprint: () => { if (bill) printBill(bill); },
  };
}
export type Orders = ReturnType<typeof useOrders>;
