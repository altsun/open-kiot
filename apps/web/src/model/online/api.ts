// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 11:49 PM Johnny Chu - Chu Hoàng Anh] L2-ONLINE-MAN — hợp đồng máy chủ của màn Đơn online. Tiền, số lượng là chuỗi thập phân.
import type { OnlineCancelKind, OnlineStatus } from '@open-kiot/retail-kernel';
import type { KeyedCall } from '../http';

export const ONLINE_HASH = '#/don-online';
/** Mở màn với bộ lọc Khách phản hồi; `turn` đổi thì bấm Xem lần nữa vẫn mở lại đúng bộ lọc. */
export const onlineFeedbackHash = (turn: number): string => `${ONLINE_HASH}?loc=feedback&luot=${turn}`;
export const onlineFilterOf = (hash: string): Filter => { const f = new URLSearchParams(hash.split('?')[1] ?? '').get('loc') as Filter; return FILTERS.includes(f) ? f : 'open'; };
export const isOnlineHash = (hash: string): boolean => /^#\/?don-online(\?|$)/.test(hash);
export interface OnlineLine { sku: string; name: string; unit: string; qty: string; price: string; /** null = mã không có trong danh mục */ item_id: string | null }
export interface OnlineOrder {
  id: string; code: string; branch: string; waiting: boolean; source: string; external_ref: string | null; customer_name: string; phone: string; address: string; note: string; ship_fee: string; lines: OnlineLine[];
  status: OnlineStatus; status_at: string; cancel_kind: OnlineCancelKind | null; cancel_reason: string; sale_id: string | null; sale_no: string | null;
  payment_notice: { amount: string; reference: string; method: string; note: string; file_id: string | null; at: string } | null;
  appointment_at: string | null; appointment_note: string; page_name: string; agent_name: string; assigned_auto: boolean; assigned_by_name: string; created_at: string;
  bom_count: number; open_requests: number; open_complaints: number; unseen: number; last_feedback: string | null;
}
export interface OnlineFile { id: string; name: string; content_type: string }
export interface OnlineEvent { id: string; kind: string; side: string; data: Record<string, unknown>; actor_name: string; at: string }
export interface Complaint { id: string; kind: string; content: string; files: OnlineFile[]; status: 'new' | 'processing' | 'resolved'; result: string; created_at: string }
export interface OnlineRequest { id: string; kind: string; payload: Record<string, unknown>; status: string; note: string; created_at: string }
export interface OnlineDetail extends OnlineOrder { messages: { id: string; at: string; sender: string; text: string; file: OnlineFile | null }[]; events: OnlineEvent[]; complaints: Complaint[]; requests: OnlineRequest[] }
export interface Counts { new: number; confirmed: number; shipping: number; requests: number; complaints: number; feedback: number; todo: number }
export interface OnlineList { rows: OnlineOrder[]; counts: Counts }
export interface BomRow { phone: string; customer_name: string; count: number; last_code: string; last_reason: string; last_at: string }
export interface Waiting { rows: OnlineOrder[]; branches: string[]; auto: { on: boolean; by_name: string; at: string | null } }
export const FILTERS = ['open', 'attention', 'feedback', 'new', 'confirmed', 'shipping', 'done', 'cancelled', 'any'] as const;
export type Filter = (typeof FILTERS)[number];
export type LineBody = Omit<OnlineLine, 'item_id'>;
export interface OrderBody { customer_name: string; phone: string; address: string; note: string; ship_fee: string; lines: LineBody[] }

const READ = { timeoutMs: 10_000 }, WRITE = 20_000;
export function onlineApi(call: KeyedCall) {
  const act = (id: string) => (input: Record<string, unknown>, key: string): Promise<OnlineDetail & { applied: boolean }> => call(`kiot.online.${id}`, input, { key, timeoutMs: WRITE });
  return {
    list: (quay: string, status: Filter, q: string): Promise<OnlineList> => call('kiot.online.list', { quay, status, q }, READ),
    get: (id: string): Promise<OnlineDetail> => call('kiot.online.get', { id }, READ),
    file: (id: string, file_id: string): Promise<{ name: string; content_type: string; data: string }> => call('kiot.online.file', { id, file_id }, { timeoutMs: 30_000 }),
    bom: async (): Promise<BomRow[]> => ((await call('kiot.online.bom', {}, READ)) as { rows: BomRow[] }).rows,
    waiting: (): Promise<Waiting> => call('kiot.online.waiting', {}, READ),
    seen: (id: string): Promise<{ changed: boolean }> => call('kiot.online.seen', { id }),
    auto: (on: boolean): Promise<Waiting['auto']> => call('kiot.online.auto-assign', { on }),
    create: act('create'), update: act('update'), move: act('move'), reschedule: act('reschedule'), cancel: act('cancel'), notice: act('notice'), request: act('request-resolve'), complaint: act('complaint-handle'), assign: act('assign'),
  };
}
export type OnlineApi = ReturnType<typeof onlineApi>;
export type OnlineWrite = 'create' | 'update' | 'move' | 'reschedule' | 'cancel' | 'notice' | 'request' | 'complaint' | 'assign';
