// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 04:49 PM Johnny Chu - Chu Hoàng Anh] L4-MAN-XDC — hợp đồng phiếu xuất điều chỉnh: kiot.stock-issue.options / items / list / get / create / cancel.
import type { KeyedCall } from '../http';
import { at } from './api';

export interface IssueOptions { chi_nhanh: string; kho: string; code_preview: string; reasons: { code: string; label: string }[] }
export interface IssueItem { item_id: string; sku: string; name: string; unit: string; qty: string; units: { unit: string; ratio: string }[] }
export interface IssueRow { issue_ref: string; issue_no: string; reason_label: string; status: 'approved' | 'cancelled'; status_label: string; created_at: string; total_items: number; total_qty: string }
export interface Issue { issue_ref: string; issue_no: string; reason_label: string; note: string; status: 'approved' | 'cancelled'; status_label: string; cancel_reason: string; created_at: string; lines: { line_key: string; sku: string; name: string; unit: string; unit_qty: string }[] }
export interface IssuePage { total: number; page: number; pages: number; rows: IssueRow[] }
export interface IssueDraft { reason_code: string; note: string; lines: { line_key: string; item_id: string; unit: string; qty: string }[] }
/** Khoá ô lọc = tên cột; giá trị là chữ người dùng gõ. */
export const ISSUE_FILTERS = ['doc_code', 'reason', 'status', 'lines', 'total_qty', 'created'] as const;
export type IssueFilters = Partial<Record<(typeof ISSUE_FILTERS)[number], string>>;

const READ = { timeoutMs: 20_000 };
/** Số gõ kiểu Việt (1.500,5) hay kiểu Anh (1500.5) ⇒ chữ số máy chủ so được; không phải số thì gửi nguyên để máy chủ trả rỗng. */
export const numText = (s: string): string => { const x = s.trim(); return /^\d{1,3}(\.\d{3})+(,\d+)?$/.test(x) ? x.replaceAll('.', '').replace(',', '.') : x.replace(',', '.'); };
const query = (q: IssueFilters) => Object.fromEntries(Object.entries({ code: q.doc_code, reason: q.reason, status_text: q.status, items: numText(q.lines ?? ''), quantity: numText(q.total_qty ?? ''), created: q.created }).map(([k, v]) => [k, (v ?? '').trim()]).filter(([, v]) => v));

export function issueApi(call: KeyedCall) {
  const list = (b: string | null, q: IssueFilters, page: number): Promise<IssuePage> => call('kiot.stock-issue.list', { ...at(b), ...query(q), page }, READ);
  return {
    options: (b: string | null): Promise<IssueOptions> => call('kiot.stock-issue.options', at(b), READ),
    items: (b: string | null, q: string): Promise<IssueItem[]> => call('kiot.stock-issue.items', { ...at(b), q }, READ).then((r: { rows: IssueItem[] }) => r.rows),
    list,
    /** Mọi trang của bộ lọc đang đặt, cho tệp Excel. */
    async all(b: string | null, q: IssueFilters): Promise<IssueRow[]> {
      const seen = new Map<string, IssueRow>(); // phiếu mới lập giữa chừng đẩy phiếu cũ sang trang sau: bỏ trùng
      for (let page = 1, last = 1; page <= last; page++) { const r = await list(b, q, page); for (const x of r.rows) seen.set(x.issue_ref, x); last = r.pages; }
      return [...seen.values()];
    },
    get: (issue_ref: string): Promise<Issue> => call('kiot.stock-issue.get', { issue_ref }, READ),
    create: (b: string | null, d: IssueDraft, key: string): Promise<Issue> => call('kiot.stock-issue.create', { ...at(b), ...d }, { key, ...READ }),
    cancel: (issue_ref: string, reason: string, key: string): Promise<Issue> => call('kiot.stock-issue.cancel', { issue_ref, reason }, { key, ...READ }),
  };
}
export type IssueApi = ReturnType<typeof issueApi>;
