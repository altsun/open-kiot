// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 11:12 PM Johnny Chu - Chu Hoàng Anh] L2-ONLINE — đơn online ở cửa hàng: xem, lập tay, sửa, đổi bước, hẹn lại, huỷ, nhắn khách, duyệt yêu cầu, xử lý khiếu nại; người điều phối chia đơn. Theo open-ketoan modules/pos/api/actions/online-{list,create,shop,bom}.ts.
import { sql } from 'kysely';
import { z } from 'zod';
import { defineAction, type ActionContext } from '@bizcity/platform/core/actions';
import { Errors } from '@bizcity/platform/core/errors';
import { ONLINE_MANUAL } from '@open-kiot/retail-kernel';
import { loadQuay, quayBranch } from '../ban-hang/nap.js';
import { CANCEL_KINDS, countsOut, detailOnline, detailOut, FILTERS, listOnline, onlineBranch, orderIn, orderOut, patchIn, readOnline, waitingOnline, type DetailOut } from './doc.js';
import { cancelOnline, createOnline, type Done, moveOnline, noteOnline, rescheduleOnline, resolveRequest, txOf, updateOnline } from './ghi.js';
import { assignOnline, autoAssign, setAutoAssign } from './noi-don.js';
import { handleComplaint, markSeen, readFile } from './tep.js';

const BASE = '/api/v1/kiot/don-online', ID = z.string().regex(/^\d{1,18}$/), QUAY = z.string().min(1).max(32);
const ofQuay = (ctx: ActionContext, i: { quay: string }) => quayBranch(txOf(ctx), ctx.tenant.id, i.quay), ofOrder = (ctx: ActionContext, i: { id: string }) => onlineBranch(txOf(ctx), ctx.tenant.id, i.id);
const read = { permission: 'kiot:don-online', effect: 'read', idempotency: 'natural' } as const, write = { permission: 'kiot:don-online', effect: 'write', idempotency: 'required' } as const, files = { sideEffects: ['documents' as const] };
const get = (path: string) => ({ http: { method: 'GET', path: `${BASE}${path}` }, mcp: false, ai: 'read' }) as const, post = (path: string) => ({ http: { method: 'POST', path: `${BASE}${path}` }, mcp: false, ai: 'deny' }) as const;
const evidence = { objectType: 'kiot.online-order', objectId: (i: { id: string }) => i.id };
const after = async (ctx: ActionContext, id: string, r: Done): Promise<DetailOut & { applied: boolean }> => ({ ...(await detailOnline(txOf(ctx), ctx.tenant.id, id)), applied: r.applied });
/** Mã nhân viên nhập phải có trong danh mục; mã bot gửi sẵn trong đơn thì để yên. */
async function knownSkus(ctx: ActionContext, lines: readonly { sku: string }[], already: readonly string[] = []): Promise<void> {
  const codes = [...new Set(lines.map((l) => l.sku))].filter((c) => !already.includes(c));
  const found = new Set((await sql<{ c: string }>`SELECT code AS c FROM cc_items WHERE tenant_id = ${ctx.tenant.id}::bigint AND code = ANY(${codes}::text[])`.execute(txOf(ctx))).rows.map((r) => r.c)), unknown = codes.filter((c) => !found.has(c));
  if (unknown.length) throw Errors.validation(`Mã hàng không có trong danh mục: ${unknown.join(', ')}`, { code: 'ONLINE_SKU_UNKNOWN', skus: unknown });
}
const doneOut = detailOut.extend({ applied: z.boolean() }), reason = z.string().trim().min(3, 'Ghi lý do, ít nhất 3 ký tự').max(500);

export const onlineListAction = defineAction({ id: 'kiot.online.list', title: 'Đơn online của cửa hàng', ...read, branchOf: ofQuay, expose: get(''),
  input: z.object({ quay: QUAY, status: z.enum(FILTERS).default('open'), q: z.string().trim().max(100).default('') }), output: z.object({ rows: z.array(orderOut), counts: countsOut }),
  handler: async (ctx, i) => listOnline(txOf(ctx), ctx.tenant.id, (await loadQuay(txOf(ctx), ctx.tenant.id, i.quay)).chiNhanh, i.status, i.q) });
export const onlineGetAction = defineAction({ id: 'kiot.online.get', title: 'Chi tiết đơn online', ...read, branchOf: ofOrder, expose: get('/:id'), input: z.object({ id: ID }), output: detailOut,
  handler: (ctx, i) => detailOnline(txOf(ctx), ctx.tenant.id, i.id) });
export const onlineFileAction = defineAction({ id: 'kiot.online.file', title: 'Ảnh, tệp khách gửi kèm đơn online', ...read, branchOf: ofOrder, expose: { ...get('/:id/tep/:file_id'), ai: 'deny' }, input: z.object({ id: ID, file_id: ID }), output: z.object({ name: z.string(), content_type: z.string(), /** base64 */ data: z.string() }),
  handler: (ctx, i) => readFile(txOf(ctx), ctx.tenant.id, i.id, i.file_id) });
/** Số điện thoại từng bom hàng: gom toàn hệ thống để cửa hàng nào cũng biết. */
export const onlineBomAction = defineAction({ id: 'kiot.online.bom', title: 'Khách bom hàng theo số điện thoại', ...read, expose: get('/bom'), input: z.object({}),
  output: z.object({ rows: z.array(z.object({ phone: z.string(), customer_name: z.string(), count: z.number(), last_code: z.string(), last_reason: z.string(), last_at: z.string() })) }),
  handler: async (ctx) => ({ rows: (await sql<{ phone: string; customer_name: string; count: number; last_code: string; last_reason: string; at: Date }>`SELECT phone, (array_agg(customer_name ORDER BY id DESC))[1] AS customer_name, count(*)::int AS count, (array_agg(code ORDER BY id DESC))[1] AS last_code,
      (array_agg(cancel_reason ORDER BY id DESC))[1] AS last_reason, max(status_at) AS at FROM kiot_online_order WHERE tenant_id = ${ctx.tenant.id}::bigint AND cancel_kind = 'bom' GROUP BY phone ORDER BY count(*) DESC, max(status_at) DESC LIMIT 500`.execute(txOf(ctx))).rows.map(({ at, ...r }) => ({ ...r, last_at: at.toISOString() })) }) });

export const onlineCreateAction = defineAction({ id: 'kiot.online.create', title: 'Lập đơn online tay', ...write, ...files, branchOf: ofQuay, expose: post(''), input: orderIn.extend({ quay: QUAY }), output: doneOut, evidence: { objectType: 'kiot.online-order', objectId: (_i, o) => o.id },
  async handler(ctx, { quay, ...i }) {
    const { chiNhanh: branch } = await loadQuay(txOf(ctx), ctx.tenant.id, quay);
    await knownSkus(ctx, i.lines);
    return after(ctx, (await createOnline(ctx, { ...i, source: ONLINE_MANUAL }, { branch, waiting: false }, 'shop')).id, { applied: true });
  } });
export const onlineUpdateAction = defineAction({ id: 'kiot.online.update', title: 'Sửa đơn online', ...write, ...files, branchOf: ofOrder, expose: post('/:id/sua'), input: z.object({ id: ID, patch: patchIn }), output: doneOut, evidence,
  async handler(ctx, i) {
    if (i.patch.lines) await knownSkus(ctx, i.patch.lines, (await readOnline(txOf(ctx), ctx.tenant.id, i.id)).lines.map((l) => l.sku));
    return after(ctx, i.id, await updateOnline(ctx, i.id, i.patch, 'shop'));
  } });
export const onlineMoveAction = defineAction({ id: 'kiot.online.move', title: 'Xác nhận, giao đi đơn online', ...write, ...files, branchOf: ofOrder, expose: post('/:id/buoc'), input: z.object({ id: ID, to: z.enum(['confirmed', 'shipping']) }), output: doneOut, evidence,
  handler: async (ctx, i) => after(ctx, i.id, await moveOnline(ctx, i.id, i.to)) });
export const onlineRescheduleAction = defineAction({ id: 'kiot.online.reschedule', title: 'Hẹn lại đơn online', ...write, ...files, branchOf: ofOrder, expose: post('/:id/hen-lai'), input: z.object({ id: ID, at: z.string().datetime({ offset: true }), note: z.string().trim().max(500).default('') }), output: doneOut, evidence,
  handler: async (ctx, i) => after(ctx, i.id, await rescheduleOnline(ctx, i.id, i.at, i.note)) });
export const onlineCancelAction = defineAction({ id: 'kiot.online.cancel', title: 'Huỷ đơn online', ...write, ...files, branchOf: ofOrder, expose: post('/:id/huy'), input: z.object({ id: ID, kind: z.enum(CANCEL_KINDS), reason }), output: doneOut, evidence,
  handler: async (ctx, i) => after(ctx, i.id, await cancelOnline(ctx, i.id, i.kind, i.reason, 'shop')) });
export const onlineNoticeAction = defineAction({ id: 'kiot.online.notice', title: 'Nhắn khách qua bot', ...write, ...files, branchOf: ofOrder, expose: post('/:id/nhan-khach'), input: z.object({ id: ID, text: z.string().trim().min(1).max(2000), topic: z.enum(['info', 'out_of_stock', 'delay']).default('info') }), output: doneOut, evidence,
  handler: async (ctx, i) => after(ctx, i.id, await noteOnline(ctx, i.id, i.text, 'shop', i.topic)) });
export const onlineRequestAction = defineAction({ id: 'kiot.online.request-resolve', title: 'Duyệt, từ chối yêu cầu của khách', ...write, ...files, branchOf: ofOrder, expose: post('/:id/yeu-cau/:request_id'), input: z.object({ id: ID, request_id: ID, accept: z.boolean(), note: z.string().trim().max(500).default('') }), output: doneOut, evidence,
  handler: async (ctx, i) => after(ctx, i.id, await resolveRequest(ctx, i.id, i.request_id, i.accept, i.note)) });
export const onlineComplaintAction = defineAction({ id: 'kiot.online.complaint-handle', title: 'Xử lý khiếu nại', ...write, ...files, branchOf: ofOrder, expose: post('/:id/khieu-nai/:complaint_id'), input: z.object({ id: ID, complaint_id: ID, status: z.enum(['processing', 'resolved']), result: z.string().trim().max(2000).default('') }), output: doneOut, evidence,
  handler: async (ctx, i) => after(ctx, i.id, await handleComplaint(ctx, i.id, i.complaint_id, i.status, i.result)) });
export const onlineSeenAction = defineAction({ id: 'kiot.online.seen', title: 'Đã xem phản hồi của khách', ...write, ...files, idempotency: 'natural', branchOf: ofOrder, expose: post('/:id/da-xem'), input: z.object({ id: ID }), output: z.object({ changed: z.boolean() }), evidence,
  handler: (ctx, i) => markSeen(ctx, i.id) });

const chia = 'kiot:don-online-chia', autoOut = z.object({ on: z.boolean(), by_name: z.string(), at: z.string().nullable() });
export const onlineWaitingAction = defineAction({ id: 'kiot.online.waiting', title: 'Đơn online chờ chia cho cửa hàng', ...read, permission: chia, expose: get('/cho-chia'), input: z.object({}), output: z.object({ rows: z.array(orderOut), branches: z.array(z.string()), auto: autoOut }),
  handler: async (ctx) => ({ rows: await waitingOnline(txOf(ctx), ctx.tenant.id), auto: await autoAssign(txOf(ctx), ctx.tenant.id),
    branches: (await sql<{ b: string }>`SELECT DISTINCT chi_nhanh AS b FROM kiot_quay WHERE tenant_id = ${ctx.tenant.id}::bigint ORDER BY 1`.execute(txOf(ctx))).rows.map((r) => r.b) }) });
export const onlineAssignAction = defineAction({ id: 'kiot.online.assign', title: 'Chia, chuyển đơn online cho cửa hàng', ...write, ...files, permission: chia, branchOf: ofOrder, expose: post('/:id/chia'), input: z.object({ id: ID, branch: z.string().trim().max(32), note: z.string().trim().max(500).default('') }), output: doneOut, evidence,
  handler: async (ctx, i) => after(ctx, i.id, await assignOnline(ctx, i.id, i.branch, i.note)) });
export const onlineAutoAction = defineAction({ id: 'kiot.online.auto-assign', title: 'Bật, tắt tự chia đơn theo cửa hàng bot chọn', ...write, ...files, permission: chia, expose: post('/tu-chia'), input: z.object({ on: z.boolean() }), output: autoOut,
  handler: (ctx, i) => setAutoAssign(ctx, i.on) });
export const ONLINE_SHOP_ACTIONS = [onlineListAction, onlineBomAction, onlineWaitingAction, onlineAutoAction, onlineGetAction, onlineFileAction, onlineCreateAction, onlineUpdateAction, onlineMoveAction, onlineRescheduleAction, onlineCancelAction, onlineNoticeAction, onlineRequestAction, onlineComplaintAction, onlineSeenAction, onlineAssignAction];
