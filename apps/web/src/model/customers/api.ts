// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 01:42 PM Johnny Chu - Chu Hoàng Anh] L1-KH2 — hợp đồng khách tại quầy: kiot.customer.search / check / orders. Số đơn, tổng chi, ghi nợ do máy chủ cộng.
import type { KeyedCall } from '../http';
import type { PointAccount } from '../sale/points';

export interface Customer { code: string; name: string; phone: string; address: string; tax_code: string; email: string; birthday?: string | null; /** false = mới có trong đơn đã bán, chưa vào danh mục. */ in_catalog: boolean;
  order_count: number; total_spent: string; credit_sold: string; last_order_at: string | null;
  /** Tên hạng, chỉ có trong danh sách tìm; '' khi cửa hàng chưa khai chương trình điểm. */ tier?: string }
export interface CustomerOrder { sale_id: string; sale_no: string; quay: string; business_date: string; created_at: string; created_by_name: string; sale_status: string; total: string; paid_total: string; debt: string; debt_remaining: string }
export interface CustomerOrders { customer: Customer; total: number; sum_total: string; page: number; page_size: number; items: CustomerOrder[] }

const READ = { timeoutMs: 10_000 };
/** Trang lịch sử của OpenPOS: 50 đơn. */
export const HISTORY_PAGE = 50;
export const LIST_MAX = 200;

/** Ô trống = máy chủ giữ giá trị cũ. */
export interface CustomerInfo { name: string; address: string; tax_code: string; email: string; birthday?: string }
const WRITE_MS = 20_000;

export const customersApi = (call: KeyedCall) => ({
  search: async (q: string, limit = 20): Promise<Customer[]> => ((await call('kiot.customer.search', { q, limit }, READ)) as { items: Customer[] }).items,
  check: (phone: string, name: string): Promise<{ status: 'exists' | 'new'; customer: Customer }> => call('kiot.customer.check', { phone, name }, READ),
  /** SĐT đã có khách thì máy chủ trả khách cũ, không đổi gì. */
  create: (body: CustomerInfo & { phone: string }, key: string): Promise<{ status: 'exists' | 'new'; customer: Customer }> => call('kiot.customer.create', { ...body }, { key, timeoutMs: WRITE_MS }),
  update: (code: string, info: CustomerInfo, key: string): Promise<Customer> => call('kiot.customer.update', { code, ...info }, { key, timeoutMs: WRITE_MS }),
  /** Tổng khách còn nợ trên các đơn của Kiot. */
  debt: async (code: string): Promise<string> => ((await call('kiot.customer.debt', { code }, READ)) as { remaining: string }).remaining,
  /** Sổ điểm, hạng và voucher đổi điểm còn dùng được. */
  points: (code: string): Promise<PointAccount> => call('kiot.customer.points', { code }, READ),
  orders: (code: string, page = 1, size = HISTORY_PAGE): Promise<CustomerOrders> => call('kiot.customer.orders', { code, page, page_size: size }, READ),
});
export type CustomersApi = ReturnType<typeof customersApi>;
