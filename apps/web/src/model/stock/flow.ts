// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 03:17 PM Johnny Chu - Chu Hoàng Anh] L1-CHUYEN-KHO — MODEL thuần: ghép đề nghị với phiếu chuyển kho thành một dòng mỗi lần chuyển, bước của luồng, lọc, việc cần xử lý. PORT open-pos@104b3075:react/src/features/khoChuyen/flow.ts.
import { canStep, planReceipt, shipBlockedFor, TransferRuleError, transferLabel, type TransferStatus } from '@open-kiot/retail-kernel';
import type { RequestRow, RequestStatus, Rows, Ticket, TicketRow, Days } from './transfer-api';

export type Stage = 'cho-duyet' | 'dang-chuyen' | 'cho-nhan' | 'xong' | 'huy';
export const STAGES: readonly ('all' | Stage)[] = ['all', 'cho-duyet', 'dang-chuyen', 'cho-nhan', 'xong', 'huy'];
/** Một lần chuyển: đề nghị kèm phiếu sinh ra từ nó, hoặc phiếu lập thẳng. */
export interface Flow { key: string; request: RequestRow | null; ticket: TicketRow | null; requestRef: string | null; transferRef: string | null; requestNo: string; transferNo: string; from: string; to: string; date: string; lines: number; qty: string; label: string; tone: string; stage: Stage; editable: boolean }

export const placeOf = (branch: string | null, kho: string): string => [branch, kho && `(${kho})`].filter(Boolean).join(' ') || '—';
export function ticketStage(t: Pick<TicketRow, 'status' | 'can_receive'>): Stage {
  if (t.status === 'rejected' || t.status === 'cancelled') return 'huy';
  if (t.status === 'received') return 'xong';
  if (t.status === 'draft') return 'cho-duyet';
  return t.can_receive ? 'cho-nhan' : 'dang-chuyen';
}
export const requestStage = (s: RequestStatus): Stage => (s === 'pending' ? 'cho-duyet' : s === 'approved' || s === 'converted' ? 'dang-chuyen' : 'huy');
const REQUEST_TONE: Record<Stage, string> = { 'cho-duyet': 'warning', 'dang-chuyen': 'info', 'cho-nhan': 'warning', xong: 'success', huy: 'danger' };

/** Bên nhận chưa thấy phiếu nháp nên phiếu của đề nghị đã duyệt có thể chưa có trong danh sách. */
export function buildFlow(x: Pick<Rows, 'tickets' | 'requests'>): Flow[] {
  const byRef = new Map(x.tickets.map((t) => [t.transfer_ref, t])), used = new Set<string>(), rows: Flow[] = [];
  for (const r of x.requests) {
    const t = (r.transfer_ref && byRef.get(r.transfer_ref)) || null;
    if (t) used.add(t.transfer_ref);
    rows.push({
      key: r.request_ref, request: r, ticket: t, requestRef: r.request_ref, transferRef: r.transfer_ref, requestNo: r.request_no, transferNo: r.transfer_no ?? '', from: r.from_branch || '—', to: placeOf(r.to_branch, r.to_kho), date: r.doc_date,
      lines: t ? t.line_count : r.line_count, qty: t ? t.total_qty : r.total_qty, editable: r.editable,
      ...(t ? { label: t.status_label, tone: t.tone, stage: ticketStage(t) } : { label: r.status_label, tone: REQUEST_TONE[requestStage(r.status)], stage: requestStage(r.status) }),
    });
  }
  for (const t of x.tickets) {
    if (used.has(t.transfer_ref)) continue;
    rows.push({ key: t.transfer_ref, request: null, ticket: t, requestRef: null, transferRef: t.transfer_ref, requestNo: '', transferNo: t.transfer_no, from: placeOf(t.from_branch, t.from_kho), to: placeOf(t.to_branch, t.to_kho), date: t.doc_date,
      lines: t.line_count, qty: t.total_qty, editable: false, label: t.status_label, tone: t.tone, stage: ticketStage(t) });
  }
  return rows.sort((a, b) => b.date.localeCompare(a.date) || (b.requestNo || b.transferNo).localeCompare(a.requestNo || a.transferNo));
}
export function stageCounts(rows: readonly Flow[]): Record<'all' | Stage, number> {
  const c = { all: rows.length, 'cho-duyet': 0, 'dang-chuyen': 0, 'cho-nhan': 0, xong: 0, huy: 0 };
  for (const r of rows) c[r.stage]++;
  return c;
}
/** Việc của chi nhánh mình: phiếu về đang chờ nhận, đề nghị chuyển về đang chờ mình duyệt. */
export const needsAction = (r: Flow): boolean => Boolean(r.ticket ? r.ticket.can_receive : r.request?.can_decide);
export function filterFlow(rows: readonly Flow[], stage: 'all' | Stage, text: string): Flow[] {
  const q = text.trim().toLowerCase();
  return rows.filter((r) => (stage === 'all' || r.stage === stage) && (!q || [r.requestNo, r.transferNo, r.from, r.to].some((v) => v.toLowerCase().includes(q))));
}
const move = (ymd: string, n: number) => new Date(Date.parse(`${ymd}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
/** Mặc định ba ngày trước tới ba ngày sau, như OpenPOS. */
export const nearDays = (today: string): Days => ({ from: move(today, -3), to: move(today, 3) });
export const badDays = (d: Days): boolean => Boolean(d.from && d.to && d.from > d.to);

/** Phía của chi nhánh đang xem, cùng luật với danh sách của máy chủ. */
export const sideOf = (p: Pick<Ticket, 'from_branch' | 'to_branch' | 'status'>, me: string): 'in' | 'out' => (p.to_branch === me && (p.from_branch !== me || canStep(p.status, 'receive')) ? 'in' : 'out');
export type Step = 'receive' | 'reject' | 'unreceive' | 'restore' | 'ship' | 'unship' | 'cancel' | 'note';
const PERM: Record<Step, string> = { receive: 'kiot:chuyen-kho-nhan', reject: 'kiot:chuyen-kho-nhan', unreceive: 'kiot:chuyen-kho-nhan', ship: 'kiot:chuyen-kho-duyet', unship: 'kiot:chuyen-kho-duyet', restore: 'kiot:chuyen-kho-huy', cancel: 'kiot:chuyen-kho-huy', note: 'kiot:chuyen-kho-lap' };
/** Nút nào hiện cho phiếu này: đúng phía, đúng trạng thái, đúng quyền. Máy chủ kiểm lại. */
export function stepsOf(p: Pick<Ticket, 'from_branch' | 'to_branch' | 'status'>, me: string, can: readonly string[]): Step[] {
  const mine = sideOf(p, me) === 'in' ? ['receive', 'reject', 'unreceive', 'restore'] as const : ['ship', 'unship', 'cancel'] as const;
  return [...mine.filter((s) => canStep(p.status, s)), ...(p.status === 'cancelled' || p.status === 'rejected' ? [] : ['note' as const])].filter((s) => can.includes(PERM[s]));
}
export const labelFor = (status: TransferStatus, side: 'in' | 'out') => transferLabel(status, side);
export const cannotShip = (p: Pick<Ticket, 'created_by' | 'edited_by'>, userId: string): string | null => shipBlockedFor({ createdBy: p.created_by, editedBy: p.edited_by }, userId);

export interface Counted { ready: boolean; bad: ReadonlySet<string>; lines: { line_key: string; qty: string }[]; short: { sku: string; got: string; want: string }[]; issue: 'over' | 'blank' | 'nothing' | null }
/** Số thực nhận từng dòng: trống, âm hoặc quá số còn chờ thì chưa nhận được. Chỉ gửi các dòng khác số còn chờ; dòng không gửi là nhận đủ. */
export function countReceipt(p: Pick<Ticket, 'lines'>, got: Record<string, string | null>): Counted {
  const open = p.lines.filter((l) => l.pending !== '0'), bad = new Set<string>();
  let issue: Counted['issue'] = null;
  for (const l of open) {
    const q = got[l.line_key];
    if (q == null) { bad.add(l.line_key); issue ??= 'blank'; continue; }
    try { planReceipt([{ lineKey: l.line_key, qty: l.pending }], [], [{ lineKey: l.line_key, qty: q }]); } catch (e) {
      if (!(e instanceof TransferRuleError)) throw e;
      if (e.code !== 'NOTHING_RECEIVED') { bad.add(l.line_key); issue ??= 'over'; }
    }
  }
  const lines = open.filter((l) => !bad.has(l.line_key) && got[l.line_key] !== l.pending).map((l) => ({ line_key: l.line_key, qty: got[l.line_key]! }));
  if (!issue && open.every((l) => got[l.line_key] === '0')) issue = 'nothing';
  return { ready: issue === null, bad, lines, issue, short: open.filter((l) => !bad.has(l.line_key) && got[l.line_key] !== l.pending).map((l) => ({ sku: l.sku, got: got[l.line_key]!, want: l.pending })) };
}
