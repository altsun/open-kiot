// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 11:54 AM Johnny Chu - Chu Hoàng Anh] L1-BILL — hợp đồng đọc đơn của quầy: kiot.sale.list (theo con trỏ), kiot.sale.get. Tiền là chuỗi thập phân.
import type { KeyedCall } from '../http';
import type { Receipt } from '../sale/api';

export interface OrderRow { sale_id: string; sale_no: string; business_date: string; quay: string; partner_name: string; total: string; payment_status: string; accounting_status: string }
export interface OrderDetail extends Receipt { partner_code: string; partner_name: string; partner_phone: string; created_by: string; created_at: string }
export interface OrderPage { rows: OrderRow[]; truncated: boolean }

const READ = { timeoutMs: 10_000 };
/** Lấy hết đơn trong khoảng ngày rồi lọc ngay trên máy, tối đa 25 trang × 200 (open-pos@104b3075:react/src/api/hooks/backoffice.ts useAllOrders). */
export const PAGE = 200;
export const MAX_PAGES = 25;

export const ordersApi = (call: KeyedCall) => ({
  async list(quay: string, from: string, to: string, stopped: () => boolean = () => false): Promise<OrderPage> {
    const rows: OrderRow[] = [];
    let cursor: string | null = null;
    for (let n = 0; n < MAX_PAGES && !stopped(); n++) {
      const r = (await call('kiot.sale.list', { quay, from, to, limit: PAGE, ...(cursor ? { cursor } : {}) }, READ)) as { items: OrderRow[]; next_cursor: string | null };
      rows.push(...r.items);
      cursor = r.next_cursor;
      if (!cursor) break;
    }
    return { rows, truncated: cursor !== null };
  },
  detail: (saleId: string): Promise<OrderDetail> => call('kiot.sale.get', { sale_id: saleId }, READ),
});
export type OrdersApi = ReturnType<typeof ordersApi>;
