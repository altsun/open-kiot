// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 02:36 AM Johnny Chu - Chu Hoàng Anh] L2-VOUCHER-MAN — MODEL quản lý đợt voucher: hợp đồng API, phiếu khai đợt, danh sách dán để phát mã. Luật nằm ở máy chủ (retail.shop-voucher); ở đây chỉ kiểm sớm để chỉ đúng ô phải sửa.
import { newId, type KeyedCall } from '../http';
import { readMoney, readQty, sign, type Fmt } from '../sale/money';

export interface AutoRule { items: string[]; min_qty: string; branches: string[] }
export interface CampaignBody {
  code: string; name: string; kind: 'cash' | 'next_purchase'; issuer: 'shop' | 'brand'; brand_partner: string; payment_method: string;
  discount_type: 'amount' | 'percent'; discount_value: string; max_discount: string; item_ids: string[]; branches: string[]; min_order: string; per_customer: number;
  valid_from: string; valid_to: string | null; valid_days: number; auto_rule: AutoRule | null; note: string; status: 'active' | 'stopped';
}
export interface Campaign extends CampaignBody { id: string; stats: { issued: number; active: number; used: number; expired: number; revoked: number; amount: string } }
export interface VoucherCode { code: string; campaign_name: string; phone: string; status: string; expires_on: string | null; used_sale_no: string | null; amount: string | null; revoke_reason: string }
export interface Issued { created: { code: string; phone: string }[]; skipped: { row: number; code: string; phone: string; reason: string }[] }
/** Dùng voucher của một đợt theo chi nhánh, không tính đơn đã huỷ. */
export interface UsageReport { branches: { branch: string; uses: number; amount: string; sales: string }[]; total: { uses: number; amount: string } }
export type IssueMode = 'generate' | 'batch' | 'import';
export type IssueBody = { mode: IssueMode; phones?: string[]; per_phone?: number; prefix?: string; qty?: number; rows?: { code: string; phone: string }[] };

const READ = { timeoutMs: 15_000 };
export const voucherAdminApi = (call: KeyedCall) => ({
  list: async (q: string): Promise<Campaign[]> => ((await call('kiot.voucher.campaign-list', { q }, READ)) as { campaigns: Campaign[] }).campaigns,
  save: (body: CampaignBody, id?: string, key = newId()): Promise<Campaign> => call('kiot.voucher.campaign-save', { ...body, ...(id ? { id } : {}) }, { key, timeoutMs: 20_000 }),
  /** Giữ nguyên `key` khi gửi lại: mất trả lời thì không phát hai lần. */
  issue: (id: string, body: IssueBody, key: string): Promise<Issued> => call('kiot.voucher.code-issue', { id, ...body }, { key, timeoutMs: 60_000 }),
  codes: (campaign_id: string, q: string, page: number): Promise<{ total: number; page: number; codes: VoucherCode[] }> => call('kiot.voucher.code-list', { campaign_id, q, page }, READ),
  report: (campaign_id: string, from: string, to: string): Promise<UsageReport> => call('kiot.voucher.report', { campaign_id, ...(from ? { from } : {}), ...(to ? { to } : {}) }, READ),
  revoke: (code: string, reason: string): Promise<unknown> => call('kiot.voucher.code-revoke', { code, reason }, { key: newId(), timeoutMs: 20_000 }),
});
export type VoucherAdminApi = ReturnType<typeof voucherAdminApi>;
export const CODES_PER_PAGE = 50;

/** Phiếu khai đợt: số để nguyên chữ người dùng gõ tới lúc lưu. */
export interface CampaignForm extends Omit<CampaignBody, 'branches' | 'per_customer' | 'valid_days' | 'auto_rule' | 'valid_to'> {
  branches: string; per_customer: string; valid_days: string; valid_to: string; auto: boolean; auto_items: string[]; auto_qty: string;
}
export const emptyCampaign = (today: string): CampaignForm => ({ code: '', name: '', kind: 'cash', issuer: 'shop', brand_partner: '', payment_method: '', discount_type: 'amount', discount_value: '', max_discount: '', item_ids: [], branches: '', min_order: '', per_customer: '',
  valid_from: today, valid_to: '', valid_days: '', auto: false, auto_items: [], auto_qty: '1', note: '', status: 'active' });
const blank = (v: string) => (sign(v) === 0 ? '' : v), many = (n: number) => (n ? String(n) : '');
export const campaignForm = ({ auto_rule, stats: _s, id: _i, ...c }: Campaign): CampaignForm => ({ ...c, max_discount: blank(c.max_discount), min_order: blank(c.min_order), branches: c.branches.join(', '), per_customer: many(c.per_customer), valid_days: many(c.valid_days),
  valid_to: c.valid_to ?? '', auto: auto_rule !== null, auto_items: auto_rule?.items ?? [], auto_qty: auto_rule?.min_qty ?? '1' });

const words = (text: string) => [...new Set(text.split(/[\s,;]+/).filter(Boolean))];
const count = (text: string, max: number): number | null => { const v = text.trim(); return v === '' ? 0 : /^\d{1,5}$/.test(v) && Number(v) <= max ? Number(v) : null; };
/** Ô đầu tiên phải sửa, hoặc nội dung để gửi. `was` = quy tắc tự phát đang có, giữ phần màn này chưa cho sửa. */
export function campaignBody(x: CampaignForm, f: Fmt = {}, was: AutoRule | null = null): { bad: string } | { body: CampaignBody } {
  const money = (v: string) => (v.trim() === '' ? '0' : readMoney(v, f)), bad = (field: string) => ({ bad: field });
  const { auto, auto_items, auto_qty, ...rest } = x, value = money(x.discount_value), max = money(x.max_discount), min = money(x.min_order), qty = readQty(auto_qty, f), per = count(x.per_customer, 1000), days = count(x.valid_days, 3650);
  if (!/^[A-Za-z0-9_.-]{1,40}$/.test(x.code.trim())) return bad('code');
  if (!x.name.trim()) return bad('name');
  if (value === null || sign(value) <= 0 || (x.discount_type === 'percent' && Number(value) > 100)) return bad('value');
  if (max === null || sign(max) < 0) return bad('max');
  if (x.kind === 'next_purchase' && x.item_ids.length === 0) return bad('items');
  if (x.issuer === 'brand' && !x.brand_partner.trim()) return bad('partner');
  if (x.issuer === 'brand' && !x.payment_method.trim()) return bad('method');
  if (min === null || sign(min) < 0) return bad('min');
  if (per === null) return bad('per');
  if (!x.valid_from) return bad('from');
  if (x.valid_to && x.valid_to < x.valid_from) return bad('to');
  if (days === null) return bad('days');
  if (auto && auto_items.length === 0) return bad('auto_items');
  if (auto && (qty === null || Number(qty) <= 0)) return bad('auto_qty');
  return { body: { ...rest, code: x.code.trim(), name: x.name.trim(), brand_partner: x.brand_partner.trim(), payment_method: x.payment_method.trim(), note: x.note.trim(), discount_value: value, max_discount: x.discount_type === 'percent' ? max : '0', min_order: min,
    item_ids: x.kind === 'cash' ? [] : x.item_ids, branches: words(x.branches).map((b) => b.toUpperCase()), per_customer: per, valid_to: x.valid_to || null, valid_days: days, auto_rule: auto ? { items: auto_items, min_qty: qty!, branches: was?.branches ?? [] } : null } };
}

export const ISSUE_MAX = 5000;
/** Đọc phần phát mã. Nạp mã: mỗi dòng một mã, cách một dấu phẩy hoặc tab là số điện thoại. */
export function issueBody(x: { mode: IssueMode; phones: string; per: string; prefix: string; qty: string; rows: string }): { bad: string } | { body: IssueBody; n: number } {
  const prefix = x.prefix.trim(), done = (body: IssueBody, n: number, field: string) => (n < 1 || n > ISSUE_MAX ? { bad: field } : { body, n });
  if (x.mode !== 'import' && !/^[A-Za-z0-9]{0,12}$/.test(prefix)) return { bad: 'prefix' };
  if (x.mode === 'batch') { const qty = count(x.qty, ISSUE_MAX) ?? 0; return done({ mode: 'batch', qty, prefix }, qty, 'qty'); }
  if (x.mode === 'generate') {
    const phones = [...new Set(x.phones.split(/[\n\r,;\t]+/).map((p) => p.trim()).filter(Boolean))], per = count(x.per, 20) ?? 0;
    return per < 1 ? { bad: 'per' } : done({ mode: 'generate', phones, per_phone: per, prefix }, phones.length * per, 'phones');
  }
  const rows = x.rows.split(/[\n\r]+/).filter((l) => l.trim()).map((l) => { const [code = '', phone = ''] = l.split(/[,;\t]/); return { code: code.trim(), phone: phone.trim() }; });
  return done({ mode: 'import', rows }, rows.length, 'rows');
}
