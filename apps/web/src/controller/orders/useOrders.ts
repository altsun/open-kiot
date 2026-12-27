// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 11:55 AM Johnny Chu - Chu Hoàng Anh] L1-BILL — CONTROLLER màn đơn hàng: tải hết đơn trong khoảng ngày của quầy, mở một đơn theo địa chỉ, in lại bill.
import { useMemo, useState } from 'react';
import { todayIso } from '@bizcity/web-shell/date-model';
import { einvoiceApi } from '../../model/einvoice/api';
import type { KeyedCall } from '../../model/http';
import { ordersApi, type OrderDetail, type OrderPage, type OrderState } from '../../model/orders/api';
import { ledgerIdOf, ledgerRow, LEDGER_SOURCE, mergeRows, wantsSales } from '../../model/orders/ledger'; // L2-BH10
import { buildBills, type BillModel } from '../../model/print/bill';
import { billShop } from '../../model/print/shop'; // P5-TC
import { collectOf, orderOf } from '../../model/route';
import { saleApi, type Identity } from '../../model/sale/api';
import { bills, cashierOf } from '../print/useBill';
import { useShopInfo } from '../print/shop-info';
import { useCounter } from '../sale/useCounter';
import { useSaleT } from '../../i18n/sale';
import { useLedger } from './useLedger';
import { useLoaded } from '../useLoaded';

export function useOrders(call: KeyedCall, hash: string, known?: Identity) {
  const api = useMemo(() => ordersApi(call), [call]);
  const sale = useMemo(() => saleApi(call), [call]), counter = useCounter(sale, known);
  const [range, setRange] = useState(() => { const d = todayIso(); return { from: d, to: d }; });
  const [state, setState] = useState<OrderState | ''>('');
  // [2026-12-28 12:34 AM Johnny Chu - Chu Hoàng Anh] L2-DHQL — lọc theo nguồn bán; nút hoá đơn của đơn
  const [source, setSource] = useState(''), [invoicing, setInvoicing] = useState<string | null>(null);
  const einvoice = useMemo(() => einvoiceApi(call), [call]);
  /** Hộp chuyển khoản đang mở lại từ chi tiết đơn. */
  const [qrOpen, setQrOpen] = useState<OrderDetail | null>(null);
  const [turn, setTurn] = useState(0);
  const { quay, who } = counter, shop = useShopInfo();
  const sales = useLoaded<OrderPage>(quay && wantsSales({ state, source }) ? JSON.stringify([quay, range, state, source, turn]) : null, (stopped) => api.list(quay!, range.from, range.to, state, stopped, source));
  const sources = useLoaded(quay ? 'nguon-ban' : null, () => sale.sources());
  const openId = orderOf(hash), ledger = useLedger(call, quay, range, { state, source }, openId, turn), { t } = useSaleT();
  // đơn của quầy hiện ngay, phiếu kế toán về sau thì chen vào; lọc riêng nguồn Kế toán thì chỉ có phiếu kế toán
  const list = useMemo((): typeof sales => {
    const extra = ledger.items.map((x) => ledgerRow(x, t));
    if (source === LEDGER_SOURCE) return { busy: ledger.busy, got: ledger.busy ? null : { data: { rows: extra, truncated: false, total: extra.length } } };
    return sales.got && 'data' in sales.got ? { ...sales, got: { data: { ...sales.got.data, rows: mergeRows(sales.got.data.rows, extra) } } } : sales;
  }, [sales.got, sales.busy, ledger.items, ledger.busy, source, t]); // eslint-disable-line react-hooks/exhaustive-deps -- sales đổi khi got hoặc busy đổi
  const detail = useLoaded<OrderDetail>(openId && !ledgerIdOf(openId) ? JSON.stringify([openId, turn]) : null, () => api.detail(openId!));
  const order = detail.got && 'data' in detail.got ? detail.got.data : null;
  const bill = useMemo<BillModel[] | null>(() => (order ? buildBills(order, {
    ...billShop(shop, order.quay, who?.tenantName), counter: counter.counters?.find((c) => c.code === order.quay)?.name ?? order.quay, cashier: cashierOf(order, who),
  }) : null), [order, who, counter.counters, shop]);
  const [collecting, setCollecting] = useState(() => collectOf(hash));
  return {
    call, canSell: Boolean(who?.permissions?.includes('kiot:ban-hang-lap')), collecting, setCollecting,
    /** Đọc lại đơn đang mở và danh sách sau khi ghi. */
    reread: () => { setCollecting(false); setTurn((n) => n + 1); },
    api, state, setState, source, setSource, sources: sources.got && 'data' in sources.got ? sources.got.data : [],
    einvoice, canInvoice: Boolean(who?.permissions?.includes('kiot:hoa-don-xem')), /** Đơn đang mở hộp hoá đơn. */ invoicing, setInvoicing,
    ledger, qrOpen, openQr: () => setQrOpen(order),
    canCancel: Boolean(who?.permissions?.includes('kiot:don-huy')),
    /** Rời hộp chuyển khoản: đọc lại đơn và danh sách. */
    leaveQr: () => { setQrOpen(null); setTurn((n) => n + 1); },
    ...counter, range, list, openId, detail: detail.got, bill,
    setRange: (from: string, to: string) => setRange({ from, to }),
    refresh: () => setTurn((n) => n + 1),
    reprint: () => { if (bill && order) void bills.run({ id: order.sale_id, no: order.sale_no, make: () => Promise.resolve(bill) }); },
  };
}
export type Orders = ReturnType<typeof useOrders>;
