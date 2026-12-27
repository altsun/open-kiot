// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 05:25 PM Johnny Chu - Chu Hoàng Anh] P5-HDDT-MAN — MODEL hoá đơn điện tử: hợp đồng API, nhãn trạng thái và câu lỗi dễ hiểu (open-pos react/src/features/einvoice/taxStatus.ts).
import type { KeyedCall } from '../http';
import { newId } from '../http';

export type Issuer = 'none' | 'kiot' | 'accounting';
export type EinvoiceState = 'none' | 'queued' | 'issued' | 'done' | 'issue_error' | 'cqt_error' | 'skipped' | 'accounting';
export const GROUPS = ['sent', 'pending', 'failed', 'skipped'] as const;
export type Group = (typeof GROUPS)[number];
export interface EinvoiceRow {
  /** adjustment: hoá đơn điều chỉnh của phiếu trả return_no. */
  kind: 'sale' | 'adjustment'; return_no: string;
  sale_id: string; sale_no: string; created_at: string; total: string; quay: string; partner_name: string; partner_phone: string; buyer_name: string; buyer_tax_code: string;
  state: EinvoiceState | 'waiting'; group: Group; invoice_no: string; invoice_date: string | null; code: string; message: string; has_z: boolean; all_z: boolean;
}
export interface EinvoiceList { issuer: Issuer; counts: Record<Group, number>; items: EinvoiceRow[] }
export const BUYER_FIELDS = ['tax_code', 'name', 'company', 'address', 'phone', 'email'] as const;
export type Buyer = Record<(typeof BUYER_FIELDS)[number], string>;
export interface EinvoiceLine { line_key: string; sku: string; name: string; unit: string; qty: string; unit_price: string; tax_code: string; net: string; tax: string; gross: string; is_gift: boolean; send: boolean; lock: 'z' | 'under24' | 'under24_order' | 'paid' | null }
export interface Einvoice {
  sale_id: string; sale_no: string; z_code: string; issuer: Issuer; state: EinvoiceState; simulated: boolean; can_issue: boolean; can_retry: boolean; can_lookup: boolean; can_attach: boolean; can_amend: boolean; all_z: boolean;
  buyer: Buyer; lines: EinvoiceLine[]; totals: { net: string; tax: string; gross: string }; invoice_no: string; invoice_date: string | null; code: string; message: string;
}
/** Hoá đơn điều chỉnh giảm của một phiếu trả; mọi số tiền là số giảm, ghi dương. */
export interface Adjustment {
  return_no: string; sale_id: string; sale_no: string; state: AdjustmentState; simulated: boolean; can_send: boolean; original: { invoice_no: string; invoice_date: string | null };
  buyer: Buyer; reason: string; lines: Omit<EinvoiceLine, 'sku' | 'is_gift' | 'send' | 'lock'>[]; totals: { net: string; tax: string; gross: string }; invoice_no: string; invoice_date: string | null; code: string; message: string;
}
export type AdjustmentState = 'none' | 'waiting' | 'no_original' | 'not_required' | 'queued' | 'issued' | 'done' | 'issue_error' | 'cqt_error';
/** Ô trống là giữ nguyên. */
export interface Amendment { invoice_no: string; invoice_date: string; reason: string }
export interface EinvoiceLog { step: string; outcome: string; code: string; message: string; actor_name: string; created_at: string }

const READ = { timeoutMs: 10_000 }, WRITE = { timeoutMs: 20_000 };
export const LIST_MAX = 2000;
export const einvoiceApi = (call: KeyedCall) => ({
  list: (from: string, to: string): Promise<EinvoiceList> => call('kiot.einvoice.list', { from, to }, READ),
  get: (sale_id: string): Promise<Einvoice> => call('kiot.einvoice.get', { sale_id }, READ),
  issuer: async (): Promise<Issuer> => ((await call('kiot.einvoice-rule.get', {}, READ)) as { issuer: Issuer }).issuer,
  log: async (sale_id: string, return_no?: string): Promise<EinvoiceLog[]> => ((await call('kiot.einvoice.log', { sale_id, ...(return_no ? { return_no } : {}) }, READ)) as { items: EinvoiceLog[] }).items,
  issue: (sale_id: string, buyer: Buyer, skip: string[]): Promise<Einvoice> => call('kiot.einvoice.issue', { sale_id, buyer, skip }, { key: newId(), ...WRITE }),
  retry: (sale_id: string): Promise<Einvoice> => call('kiot.einvoice.retry', { sale_id }, { key: newId(), ...WRITE }),
  lookup: (sale_id: string): Promise<Einvoice> => call('kiot.einvoice.lookup', { sale_id }, { key: newId(), ...WRITE }),
  attach: (sale_id: string, invoice_no: string): Promise<Einvoice> => call('kiot.einvoice.attach', { sale_id, invoice_no }, { key: newId(), ...WRITE }),
  amend: (sale_id: string, a: Amendment): Promise<Einvoice> => call('kiot.einvoice.amend', { sale_id, reason: a.reason, ...(a.invoice_no ? { invoice_no: a.invoice_no } : {}), ...(a.invoice_date ? { invoice_date: a.invoice_date } : {}) }, { key: newId(), ...WRITE }),
  adjustment: (return_no: string): Promise<Adjustment> => call('kiot.einvoice-adjustment.get', { return_no }, READ),
  adjust: (return_no: string): Promise<Adjustment> => call('kiot.einvoice-adjustment.issue', { return_no }, { key: newId(), ...WRITE }),
  setIssuer: (issuer: Issuer, reason: string): Promise<{ issuer: Issuer }> => call('kiot.einvoice-rule.set', { issuer, reason }, { key: newId(), ...WRITE }),
});
export type EinvoiceApi = ReturnType<typeof einvoiceApi>;

/** Còn đang chạy ngầm: màn hỏi lại tới khi xong. */
export const running = (s: EinvoiceState | AdjustmentState): boolean => s === 'queued' || s === 'issued';
/** Khoá chữ của trạng thái; đơn chưa gửi mà không có dòng phải khai là không cần gửi. */
export const stateKey = (x: { state: EinvoiceState | AdjustmentState; all_z: boolean }): string => `ei_state.${x.state === 'none' && x.all_z ? 'skipped' : x.state}`;

const FRIENDLY: readonly (readonly [RegExp, string])[] = [
  [/UNAVAILABLE|ECONN|TIMEOUT|FETCH FAILED|SOCKET|NETWORK/, 'ei_err_network'],
  [/ORIGINAL.*NOT.*ACCEPT|CHƯA CHẤP NHẬN/, 'ei_err_original'],
  [/INVOICE_NO_USED/, 'ei_err_no_used'],
  [/INVOICE_NOT_FOUND|KHÔNG TÌM THẤY HOÁ ĐƠN|KHÔNG TÌM THẤY HÓA ĐƠN/, 'ei_err_not_found'],
  [/TAX_RATE|TAX_PERCENTAGE|THUẾ SUẤT/, 'ei_err_rate'],
  [/BUYER|TAX_CODE|MÃ SỐ THUẾ|MST/, 'ei_err_buyer'],
];
/** Khoá câu dễ hiểu cho lỗi của nhà cung cấp; null = giữ nguyên câu gốc. */
export const friendlyKey = (code: string, message: string): string | null => { const s = `${code} ${message}`.toUpperCase(); return FRIENDLY.find(([re]) => re.test(s))?.[1] ?? null; };
/** Nhãn nút mở hoá đơn điều chỉnh, theo việc còn phải làm. */
export const adjustmentAction = (s: EinvoiceState | AdjustmentState): string => `ei_adjust_open.${failed(s) ? 'retry' : s === 'waiting' ? 'original' : s === 'none' ? 'preview' : 'view'}`;
export const failed = (s: EinvoiceState | AdjustmentState): boolean => s === 'issue_error' || s === 'cqt_error';
/** Lỗi do thông tin người mua: mở lại ô để sửa. */
export const buyerFault = (x: { state: EinvoiceState; code: string; message: string }): boolean => x.state === 'issue_error' && friendlyKey(x.code, x.message) === 'ei_err_buyer';
