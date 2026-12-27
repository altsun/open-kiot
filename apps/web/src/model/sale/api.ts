// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 11:08 AM Johnny Chu - Chu Hoàng Anh] P3-2 — hợp đồng máy chủ màn bán dùng (mã action + hình trả về). Tiền, số lượng là chuỗi thập phân.
import type { KeyedCall } from '../http';
import type { ConfirmBody } from './attempt';
import type { FoundItem } from './cart';
import type { FoundPartner } from './customer';

export interface Identity { tenantId: string; tenantName: string; userId: string; userName: string; permissions?: string[] }
export interface Counter { code: string; name: string; kho: string }
export interface QuotedLine {
  line_key: string; item_id: string; sku: string; name: string; unit: string; qty: string; unit_price_gross: string; discount_gross: string;
  tax_code: string; gross: string; net: string; tax: string; is_gift: boolean;
}
export interface Quote { quay: string; lines: QuotedLine[]; totals: { before_tax: string; tax: string; total: string } }
/** Phần chuyển khoản QR của đơn: waiting | paid | cancelled. */
export interface QrPart { amount: string; status: string; expires_at: string; paid_at: string | null; source: string; payment_ref: string }
export interface Receipt extends Quote {
  sale_id: string; sale_no: string; business_date: string; paid_total: string; debt: string; /** Tiền hàng trả lại đối trừ vào đơn đổi hàng. */ offset: string; change: string; partner_name?: string; payment_status: string; sale_status: string; accounting_status: string; qr: QrPart | null;
  payments: { method: string; amount: string; tendered: string | null }[];
}

/** Công tắc của cửa hàng: bán ghi nợ, giảm tay cho mọi nhân viên. */
export interface SaleRule { sell_on_credit: boolean; manual_promo_all: boolean }
export type Shift = { opened_at: string } | null;

const READ = { timeoutMs: 10_000 };
export const CONFIRM_TIMEOUT_MS = 20_000;

export const saleApi = (call: KeyedCall) => ({
  async me(): Promise<Identity> {
    const m = (await call('core.auth.me', {}, READ)) as { user: { id: string; email: string; fullName?: string }; tenant: { id: string; name: string }; permissions?: string[] };
    return { tenantId: m.tenant.id, tenantName: m.tenant.name, userId: m.user.id, userName: m.user.fullName || m.user.email, permissions: m.permissions ?? [] };
  },
  counters: async (): Promise<Counter[]> => ((await call('kiot.counter.mine', {}, READ)) as { items: Counter[] }).items,
  search: async (quay: string, q: string, limit: number): Promise<FoundItem[]> => ((await call('kiot.sale.search-items', { quay, q, limit }, READ)) as { items: FoundItem[] }).items,
  /** Ca đang mở của quầy; máy chủ trả 404 khi chưa có ca. */
  async shift(quay: string): Promise<Shift> {
    try { return (await call('kiot.ca.current', { quay }, READ)) as { opened_at: string }; } catch (e) {
      if ((e as { status?: number }).status === 404) return null;
      throw e;
    }
  },
  saleRule: async (): Promise<SaleRule> => (await call('kiot.sale-rule.get', {}, READ)) as SaleRule,
  /** Khách trong danh mục theo mã (= SĐT), tên, MST; bỏ nhà cung cấp và khách đã lưu trữ. */
  customers: async (q: string): Promise<FoundPartner[]> => ((await call('catalog.partner.list', { q, limit: 20, 'f.kind.in': 'customer,both' }, READ)) as { data: FoundPartner[] }).data,
  customer: async (id: string): Promise<{ code: string; name: string; phone: string }> => (await call('catalog.partner.get', { id }, READ)) as { code: string; name: string; phone: string },
  blocksStock: async (): Promise<boolean> => ((await call('kiot.stock-policy.get', {}, READ)) as { value: string }).value === 'block',
  quote: (quay: string, lines: ConfirmBody['lines']): Promise<Quote> => call('kiot.sale.quote', { quay, lines }, READ),
  confirm: (body: ConfirmBody, key: string): Promise<Receipt> => call('kiot.sale.confirm', { ...body }, { key, timeoutMs: CONFIRM_TIMEOUT_MS }),
});
export type SaleApi = ReturnType<typeof saleApi>;
