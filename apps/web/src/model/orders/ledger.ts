// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 01:13 AM Johnny Chu - Chu Hoàng Anh] L2-BH10 — MODEL phiếu bán lẻ kế toán lập (BH10) trong danh sách đơn: chỉ xem, không cộng vào tiền quầy. ADAPT open-pos@104b3075:react/src/api/ketoanOrders.ts (ketoanToOrder, wantsKetoan, wantsPos, mergeOrders).
import type { ShellT } from '@bizcity/web-shell/i18n-core';
import type { KeyedCall } from '../http';
import type { OrderRow, OrderState, Printed } from './api';

/** Mã ở ô lọc Nguồn bán; chữ thường nên không trùng mã nguồn bán của cửa hàng. */
export const LEDGER_SOURCE = 'ke-toan';
const PREFIX = 'kt:';
export interface LedgerItem { doc_id: string; doc_no: string; business_date: string; created_at: string; partner_code: string; partner_name: string; partner_phone: string; /** Có trong danh mục khách: mới bán tiếp được. */ in_catalog: boolean;
  total: string; paid: string; debt: string; items: string; payments: { method: string; amount: string }[]; channel: string }
export interface LedgerList { linked: boolean; items: LedgerItem[]; truncated: boolean; synced_at: string | null; covered_from: string | null; problem: string }
export interface LedgerDetail extends LedgerItem { before_tax: string; tax: string; note: string; lines: { line_key: string; sku: string; name: string; unit: string; qty: string; unit_price: string; discount: string; gross: string; is_gift: boolean }[] }

const READ = { timeoutMs: 10_000 };
export const ledgerApi = (call: KeyedCall) => ({
  list: (quay: string, from: string, to: string): Promise<LedgerList> => call('kiot.accounting-sale.list', { quay, ...(from ? { from } : {}), ...(to ? { to } : {}) }, READ),
  detail: (quay: string, docId: string): Promise<LedgerDetail> => call('kiot.accounting-sale.get', { quay, doc_id: docId }, READ),
});

/** Mã mở chi tiết ở địa chỉ trang: phiếu kế toán mang tiền tố riêng. */
export const ledgerIdOf = (openId: string | null): string | null => (openId?.startsWith(PREFIX) ? openId.slice(PREFIX.length) : null);
export const ledgerRow = (x: LedgerItem, t: ShellT): OrderRow => ({
  sale_id: PREFIX + x.doc_id, sale_no: x.doc_no, business_date: x.business_date, quay: '', partner_name: x.partner_name, partner_phone: x.partner_phone, total: x.total, payment_status: '', sale_status: 'confirmed', accounting_status: '',
  payments: x.payments, paid_total: x.paid, debt: x.debt, debt_remaining: x.debt, offset: '0', qr_waiting: '0', items: x.items, created_at: x.created_at, created_by_name: '', source_name: t('ol_kt.source'), z_code: '',
  ledger: { partner_code: x.in_catalog ? x.partner_code : '' },
});
export const isLedger = (r: Pick<OrderRow, 'ledger'>): boolean => r.ledger !== undefined;

export interface OrderFilter { state: OrderState | ''; source: string; printed?: Printed }
/** Phiếu kế toán luôn là phiếu đã duyệt, tức Hoàn tất. */
export const wantsLedger = (f: OrderFilter): boolean => (f.state === '' || f.state === 'completed') && (f.source === '' || f.source === LEDGER_SOURCE) && !f.printed; // lọc theo dấu in bill thì chỉ có đơn của quầy
export const wantsSales = (f: OrderFilter): boolean => f.source !== LEDGER_SOURCE;
/** Mới nhất trước. */
export const mergeRows = (sales: readonly OrderRow[], ledger: readonly OrderRow[]): OrderRow[] =>
  (ledger.length === 0 ? [...sales] : [...sales, ...ledger].sort((a, b) => (a.created_at < b.created_at ? 1 : a.created_at > b.created_at ? -1 : 0)));

/** Câu báo nhỏ trên bảng, null = không có gì để nói. Không bao giờ chặn danh sách đơn của quầy. */
export function ledgerNote(got: LedgerList | 'failed' | null, from: string): { key: string; from?: string } | null {
  if (got === 'failed') return { key: 'ol_kt.unreachable' };
  if (!got || !got.linked) return null;
  if (got.problem) return { key: `ol_kt.${got.problem}` };
  if (got.truncated) return { key: 'ol_kt.cut' };
  return got.covered_from && (!from || from < got.covered_from) ? { key: 'ol_kt.covered', from: got.covered_from } : null;
}
