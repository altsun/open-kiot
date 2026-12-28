// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 05:25 PM Johnny Chu - Chu Hoàng Anh] P5-HDDT-MAN — MODEL hoá đơn điện tử: hợp đồng API, nhãn trạng thái và câu lỗi dễ hiểu (open-pos react/src/features/einvoice/taxStatus.ts).
import { invoiceBuyerName, taxDigits, validEmail } from '@open-kiot/retail-kernel';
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
  state: EinvoiceState | 'waiting'; group: Group; invoice_no: string; invoice_date: string | null; code: string; message: string; has_z: boolean; z_code: string; all_z: boolean; /** null: hoá đơn điều chỉnh. */ under24: boolean | null;
}
export interface Mail { ok: boolean; /** Không biết thư đã đi hay chưa. */ unsure: boolean; message: string }
export interface Taxpayer { code: string; found: boolean; name: string; address: string; /** Câu nhắc hoặc lý do không tra được. */ message: string }
export interface EinvoiceList { issuer: Issuer; /** Chi nhánh đang khoá sổ. */ books: { branch: string; label: string }[]; counts: Record<Group, number>; items: EinvoiceRow[] }
export const BUYER_FIELDS = ['tax_code', 'name', 'company', 'address', 'phone', 'email'] as const;
export type Buyer = Record<(typeof BUYER_FIELDS)[number], string>;
export interface EinvoiceLine { line_key: string; sku: string; name: string; unit: string; qty: string; unit_price: string; tax_code: string; net: string; tax: string; gross: string; is_gift: boolean; /** Hàng bán dưới 24 tháng. */ under24: boolean; /** Quà không rõ của hàng nào. */ parent_unknown: boolean; send: boolean; lock: 'z' | 'under24' | 'under24_order' | 'paid' | null }
export interface SaleDoc { created_at: string; customer: string; phone: string; cashier: string; total: string; debt: string; payments: { method: string; amount: string }[] }
/** Phiếu trả của hoá đơn điều chỉnh: mọi dòng khách trả, kể cả dòng không có trên hoá đơn. */
export interface ReturnDoc { return_no: string; sale_no: string; created_at: string; created_by_name: string; partner_name: string; partner_phone: string; total: string; refund_method: string; reason: string; lines: { line_key: string; sku: string; name: string; unit: string; qty: string; refund: string }[] }
export interface Einvoice {
  /** Phiếu bán của hoá đơn. */ doc: SaleDoc;
  sale_id: string; sale_no: string; z_code: string; issuer: Issuer; state: EinvoiceState; simulated: boolean; /** Câu báo khi đơn đã khoá sổ; trống = còn mở. */ book_closed: string; can_issue: boolean; can_retry: boolean; can_lookup: boolean; can_attach: boolean; can_amend: boolean; all_z: boolean;
  buyer: Buyer; lines: EinvoiceLine[]; totals: { net: string; tax: string; gross: string }; invoice_no: string; invoice_date: string | null; code: string; message: string; /** Lần gửi thư gần nhất cho khách. */ mail: Mail | null; /** Địa chỉ của thư còn đang gửi; trống là không có. */ mailing: string;
}
/** Hoá đơn điều chỉnh giảm của một phiếu trả; mọi số tiền là số giảm, ghi dương. */
export interface Adjustment {
  return_no: string; sale_id: string; sale_no: string; state: AdjustmentState; /** Kiot đang phát hành hoá đơn cho cửa hàng. */ enabled: boolean; simulated: boolean; can_send: boolean; book_closed: string; original: { invoice_no: string; invoice_date: string | null };
  buyer: Buyer; reason: string; lines: Omit<EinvoiceLine, 'sku' | 'is_gift' | 'under24' | 'parent_unknown' | 'send' | 'lock'>[]; totals: { net: string; tax: string; gross: string }; invoice_no: string; invoice_date: string | null; code: string; message: string;
}
export type AdjustmentState = 'none' | 'waiting' | 'no_original' | 'not_required' | 'queued' | 'issued' | 'done' | 'issue_error' | 'cqt_error';
/** Ô trống là giữ nguyên. */
export interface Amendment { invoice_no: string; invoice_date: string; reason: string }
export interface EinvoiceLog { step: string; outcome: string; code: string; message: string; actor_name: string; created_at: string }

const READ = { timeoutMs: 10_000 }, WRITE = { timeoutMs: 20_000 };
export const LIST_MAX = 2000;
export const einvoiceApi = (call: KeyedCall) => ({
  list: (from: string, to: string, q = ''): Promise<EinvoiceList> => call('kiot.einvoice.list', { from, to, ...(q ? { q } : {}) }, READ),
  get: (sale_id: string): Promise<Einvoice> => call('kiot.einvoice.get', { sale_id }, READ),
  log: async (sale_id: string, return_no?: string): Promise<EinvoiceLog[]> => ((await call('kiot.einvoice.log', { sale_id, ...(return_no ? { return_no } : {}) }, READ)) as { items: EinvoiceLog[] }).items,
  issue: (sale_id: string, buyer: Buyer, skip: string[], confirm_under24: boolean): Promise<Einvoice> => call('kiot.einvoice.issue', { sale_id, buyer, skip, confirm_under24 }, { key: newId(), ...WRITE }),
  retry: (sale_id: string): Promise<Einvoice> => call('kiot.einvoice.retry', { sale_id }, { key: newId(), ...WRITE }),
  lookup: (sale_id: string): Promise<Einvoice> => call('kiot.einvoice.lookup', { sale_id }, { key: newId(), ...WRITE }),
  attach: (sale_id: string, invoice_no: string): Promise<Einvoice> => call('kiot.einvoice.attach', { sale_id, invoice_no }, { key: newId(), ...WRITE }),
  amend: (sale_id: string, a: Amendment): Promise<Einvoice> => call('kiot.einvoice.amend', { sale_id, reason: a.reason, ...(a.invoice_no ? { invoice_no: a.invoice_no } : {}), ...(a.invoice_date ? { invoice_date: a.invoice_date } : {}) }, { key: newId(), ...WRITE }),
  adjustment: (return_no: string): Promise<Adjustment> => call('kiot.einvoice-adjustment.get', { return_no }, READ),
  returnDoc: (return_no: string): Promise<ReturnDoc> => call('kiot.return.get', { return_no }, READ),
  adjust: (return_no: string): Promise<Adjustment> => call('kiot.einvoice-adjustment.issue', { return_no }, { key: newId(), ...WRITE }),
  pdf: (sale_id: string, return_no?: string): Promise<{ filename: string; content_type: string; content: string }> => call('kiot.einvoice.pdf', { sale_id, ...(return_no ? { return_no } : {}) }, WRITE),
  email: (sale_id: string, emails: string[], key: string): Promise<{ emails: string[] }> => call('kiot.einvoice.email', { sale_id, emails }, { key, ...WRITE }),
  taxpayer: (tax_code: string): Promise<Taxpayer> => call('kiot.taxpayer.lookup', { tax_code }, READ),
  issuer: async (): Promise<Issuer> => ((await call('kiot.einvoice-rule.get', {}, READ)) as { issuer: Issuer }).issuer,
  setIssuer: (issuer: Issuer, reason: string): Promise<{ issuer: Issuer }> => call('kiot.einvoice-rule.set', { issuer, reason }, { key: newId(), ...WRITE }),
});
export type EinvoiceApi = ReturnType<typeof einvoiceApi>;

/** Mã hàng bán dưới 24 tháng phải hỏi lần hai trước khi Kiot gửi thuế. */
export const youngSkus = (x: Pick<Einvoice, 'issuer' | 'lines'>): string[] => (x.issuer === 'kiot' ? [...new Set(x.lines.filter((l) => l.under24).map((l) => l.sku))] : []);
/** Cột Nhóm tuổi của màn Gửi thuế. */
export const ageKey = (under24: boolean | null): string => `ei_age.${under24 === null ? 'none' : under24 ? 'under' : 'over'}`;

/** Còn đang chạy ngầm: màn hỏi lại tới khi xong. */
export const running = (s: EinvoiceState | AdjustmentState): boolean => s === 'queued' || s === 'issued';
/** Khoá chữ của trạng thái; đơn chưa gửi mà không có dòng phải khai là không cần gửi. */
export const stateKey = (x: { state: EinvoiceState | AdjustmentState; all_z: boolean }): string => `ei_state.${x.state === 'none' && x.all_z ? 'skipped' : x.state}`;

// [2026-12-28 12:32 AM Johnny Chu - Chu Hoàng Anh] P5-QUET — thêm đăng nhập, quyền, quá chậm, trùng, nhà cung cấp hỏng, dữ liệu sai (taxStatus.ts:40-62)
const FRIENDLY: readonly (readonly [RegExp, string])[] = [
  [/TIMEOUT|TIMED OUT|QUÁ THỜI GIAN/, 'ei_err_slow'],
  [/HTTP 401|UNAUTHORIZED|BASIC AUTH/, 'ei_err_account'],
  [/HTTP 403|FORBIDDEN/, 'ei_err_denied'],
  [/DUPLICATE|ĐÃ TỒN TẠI|ĐÃ PHÁT HÀNH TRƯỚC/, 'ei_err_duplicate'],
  [/HTTP 50\d/, 'ei_err_provider'],
  [/UNAVAILABLE|ECONN|FETCH FAILED|SOCKET|NETWORK|CURL|\bTLS\b|\bSSL\b|UNEXPECTED EOF/, 'ei_err_network'],
  [/VALIDATE_ADJUSTED_REPLACE_INVOICE|ORIGINAL.*NOT.*ACCEPT|CHƯA (ĐƯỢC CQT )?CHẤP NHẬN/, 'ei_err_original'],
  [/INVOICE_NO_USED/, 'ei_err_no_used'],
  [/INVOICE_NULL|INVOICE_NOT_FOUND|KHÔNG TÌM THẤY HOÁ ĐƠN|KHÔNG TÌM THẤY HÓA ĐƠN/, 'ei_err_not_found'],
  [/TAX_RATE|TAX_?PERCENTAGE|THUẾ SUẤT/, 'ei_err_rate'],
  [/BUYER|TAX_CODE|MÃ SỐ THUẾ|MST/, 'ei_err_buyer'],
  [/HTTP 400/, 'ei_err_data'],
];
/** Cột Ghi chú: chứng từ liên quan (hoá đơn điều chỉnh của đơn nào, bill Z nào). Đang tìm đúng mã bill Z thì nói đó là phiếu mã Z của đơn nào. */
// [2026-12-28 09:11 AM Johnny Chu - Chu Hoàng Anh] L3-HDDT-NOT
export const relatedKey = (x: Pick<EinvoiceRow, 'kind' | 'sale_no' | 'z_code'>, q = ''): readonly [string, Record<string, string>] | null => (x.kind === 'adjustment' ? ['ei_for_sale', { no: x.sale_no }] : !x.z_code ? null : q.trim().toUpperCase() === x.z_code.toUpperCase() ? ['ei_is_bill_z', { z: x.z_code, no: x.sale_no }] : ['ei_has_bill_z', { z: x.z_code }]);
/** Cột Lỗi: đơn không có dòng nào gửi thuế thì nói thẳng. */
export const errorNote = (x: Pick<EinvoiceRow, 'code' | 'message' | 'all_z'>): { key: string } | { text: string } => { const k = x.message ? friendlyKey(x.code, x.message) : null; return k ? { key: k } : x.message ? { text: x.message } : x.all_z ? { key: 'ei_all_z' } : { text: '' }; };
/** Khoá câu dễ hiểu cho lỗi của nhà cung cấp; null = giữ nguyên câu gốc. */
export const friendlyKey = (code: string, message: string): string | null => { const s = `${code} ${message}`.toUpperCase(); return FRIENDLY.find(([re]) => re.test(s))?.[1] ?? null; };
/** Nhãn nút mở hoá đơn điều chỉnh, theo việc còn phải làm. */
export const adjustmentAction = (s: EinvoiceState | AdjustmentState): string => `ei_adjust_open.${failed(s) ? 'retry' : s === 'waiting' ? 'original' : s === 'none' ? 'preview' : 'view'}`;
export const failed = (s: EinvoiceState | AdjustmentState): boolean => s === 'issue_error' || s === 'cqt_error';
/** Nút ở hộp trả hàng xong (TaxButtons.tsx returnTaxView). Hoá đơn gốc và phiếu cùng một CSDL nên không có "chưa đồng bộ". */
export const returnTaxView = (x: Pick<Adjustment, 'state'>): 'no_original' | 'waiting' | 'not_required' | 'send' | 'running' | 'retry' | 'done' => (failed(x.state) ? 'retry' : running(x.state) ? 'running' : x.state === 'none' ? 'send' : (x.state as 'no_original' | 'waiting' | 'not_required' | 'done'));
/** Bỏ trống, bỏ trùng; sai một địa chỉ thì không gửi gì. */
export function cleanEmails(raw: readonly string[]): { emails: string[]; bad: string[]; problem: 'ei_mail_empty' | 'ei_mail_bad' | null } {
  const emails = [...new Set(raw.map((x) => x.trim()).filter(Boolean))], bad = emails.filter((x) => !validEmail(x));
  return { emails, bad, problem: emails.length === 0 ? 'ei_mail_empty' : bad.length ? 'ei_mail_bad' : null };
}
// [2026-12-28 12:32 AM Johnny Chu - Chu Hoàng Anh] P5-QUET — việc làm được của một hoá đơn bán, một chỗ cho cả hộp (taxStatus.ts:143 detailActions). Việc ghi do máy chủ cho phép.
export type DocAction = 'pdf' | 'email' | 'amend' | 'resend' | 'lookup' | 'attach' | 'log';
export const docActions = (x: Pick<Einvoice, 'state' | 'issuer' | 'invoice_no' | 'code' | 'message' | 'can_retry' | 'can_lookup' | 'can_attach' | 'can_amend'>): DocAction[] => {
  const paper = x.invoice_no !== '' && x.issuer === 'kiot';
  const on: Record<DocAction, boolean> = { pdf: paper, email: paper && x.state === 'done', amend: x.can_amend, resend: x.can_retry && !buyerFault(x), lookup: x.can_lookup, attach: x.can_attach, log: x.state !== 'none' };
  return (Object.keys(on) as DocAction[]).filter((k) => on[k]);
};
/** Người mua sẽ in trên hoá đơn: ô có chữ mới hiện. Có mã số thuế mà tên còn trống hoặc là khách lẻ thì chưa có tên để in. */
export function previewBuyer(b: Buyer): { name: string | null; rows: [Exclude<keyof Buyer, 'name'>, string][] } {
  const name = invoiceBuyerName(b.name);
  return { name: taxDigits(b.tax_code) && name === invoiceBuyerName('') ? null : name, rows: (['company', 'tax_code', 'address', 'phone', 'email'] as const).flatMap((k): [Exclude<keyof Buyer, 'name'>, string][] => (b[k].trim() ? [[k, b[k].trim()]] : [])) };
}
/** Lỗi do thông tin người mua: mở lại ô để sửa. */
export const buyerFault = (x: { state: EinvoiceState; code: string; message: string }): boolean => x.state === 'issue_error' && friendlyKey(x.code, x.message) === 'ei_err_buyer';
