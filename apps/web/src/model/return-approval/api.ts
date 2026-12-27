// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 12:25 AM Johnny Chu - Chu Hoàng Anh] L2-TRA-DUYET-MAN — MODEL yêu cầu duyệt trả hàng và luật nhận trả của chi nhánh: hợp đồng API, và hộp Hoàn hàng đang ở bước nào. Theo open-pos react/src/features/returns/ReturnDialog.tsx:86,134,342.
import type { KeyedCall } from '../http';
import { RETURNS_HASH } from '../route';

export type Condition = 'good' | 'bad';
export interface Block { code: string; cause: string; message: string; /** Xin duyệt được. */ approvable: boolean }
export type RequestStatus = 'pending' | 'approved' | 'rejected' | 'used';
export interface ReturnRequest { request_id: string; sale_no: string; sale_branch: string; sale_date: string; partner_name: string; partner_phone: string; branch: string; cross_shop: boolean; late: boolean; deadline: string; status: RequestStatus;
  refund_total: string; reason: string; note: string; requested_by: string; requested_by_name: string; requested_at: string; decided_by_name: string; decided_at: string | null; decision_note: string; return_no: string;
  lines: { line_key: string; sku: string; name: string; unit: string; qty: string; condition: Condition; refund: string }[]; log: { step: 'submit' | 'approve' | 'reject' | 'use'; by: string; note: string; at: string }[] }
export interface RequestBody { quay: string; sale_no: string; lines: { line_key: string; qty: string; condition: Condition }[]; reason: string; note: string }
export interface BranchRule { branch: string; tax_code: string; bad_kho: string; return_days: number | null; accept_other: boolean; reason: string; by: string; changed_at: string | null }
export type RuleForm = Pick<BranchRule, 'tax_code' | 'bad_kho' | 'accept_other'> & { days: string };

const READ = { timeoutMs: 10_000 }, WRITE = 20_000;
export const approvalApi = (call: KeyedCall) => ({
  send: (body: RequestBody, key: string): Promise<ReturnRequest> => call('kiot.return-request.create', { ...body }, { key, timeoutMs: WRITE }) as Promise<ReturnRequest>,
  list: async (from: string, to: string, status: RequestStatus | ''): Promise<ReturnRequest[]> => ((await call('kiot.return-request.list', { from, to, ...(status ? { status } : {}) }, READ)) as { items: ReturnRequest[] }).items,
  decide: (id: string, approve: boolean, note: string, key: string): Promise<ReturnRequest> => call('kiot.return-request.decide', { request_id: id, approve, note }, { key, timeoutMs: WRITE }) as Promise<ReturnRequest>,
  rules: (): Promise<{ default_days: number; items: BranchRule[] }> => call('kiot.return-rule.list', {}, READ) as Promise<{ default_days: number; items: BranchRule[] }>,
  setRule: (branch: string, f: RuleForm, reason: string, key: string): Promise<BranchRule> =>
    call('kiot.return-rule.set', { branch, tax_code: f.tax_code.trim(), bad_kho: f.bad_kho.trim().toUpperCase(), return_days: daysOf(f.days) ?? null, accept_other: f.accept_other, reason }, { key, timeoutMs: WRITE }) as Promise<BranchRule>,
});
export const formOf = (r: BranchRule): RuleForm => ({ tax_code: r.tax_code, bad_kho: r.bad_kho, accept_other: r.accept_other, days: r.return_days === null ? '' : String(r.return_days) });
/** Ô hạn trả riêng: trống = theo hạn chung (null); ngoài 0–60 hoặc không phải số nguyên = undefined, chưa cho lưu. */
export const daysOf = (text: string): number | null | undefined => { const s = text.trim(); return s === '' ? null : /^\d{1,2}$/.test(s) && Number(s) <= 60 ? Number(s) : undefined; };

export const REQUESTS_HASH = `${RETURNS_HASH}/yeu-cau`;
export const isRequestsHash = (hash: string): boolean => /^#\/?hoan-hang\/yeu-cau(\?|$)/.test(hash);

/** Bước của hộp Hoàn hàng: lập phiếu luôn, phải xin duyệt, đang chờ, đã duyệt (khoá nội dung), hoặc không trả ở đây được. */
export interface Gate { step: 'direct' | 'ask' | 'wait' | 'approved' | 'stop'; why: 'late' | 'cross_shop' | null; /** Câu của máy chủ khi không trả ở đây được. */ stop: string | null; /** Yêu cầu đang xét, hoặc yêu cầu vừa bị từ chối. */ request: ReturnRequest | null }
export function gateOf(x: { late: boolean; blocks: readonly Block[]; requests: readonly ReturnRequest[] }): Gate {
  const hard = x.blocks.filter((b) => !b.approvable);
  if (hard.length) return { step: 'stop', why: null, stop: hard.map((b) => b.message).join('. '), request: null };
  const why = x.blocks.length > 0 ? 'cross_shop' as const : x.late ? 'late' as const : null;
  if (!why) return { step: 'direct', why, stop: null, request: null };
  const open = x.requests.find((r) => r.status === 'pending' || r.status === 'approved');
  if (open) return { step: open.status === 'approved' ? 'approved' : 'wait', why, stop: null, request: open };
  return { step: 'ask', why, stop: null, request: x.requests[0]?.status === 'rejected' ? x.requests[0] : null };
}
