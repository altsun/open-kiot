// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 11:12 PM Johnny Chu - Chu Hoàng Anh] L2-ONLINE — cổng cho bot bán online (khoá máy, quyền kiot:don-online-bot): đẩy đơn, chuyển việc của khách, hỏi có gì mới. Lệnh ghi mang event_id của bot nên gửi lại không làm lại. Bot không bán, không xem hoá đơn. Theo open-ketoan modules/pos/api/actions/online-bot-api.ts.
import { sql } from 'kysely';
import { z } from 'zod';
import { defineAction, type ActionContext } from '@bizcity/platform/core/actions';
import { onlineBotActions, ONLINE_MANUAL } from '@open-kiot/retail-kernel';
import { COMPLAINT_KINDS, detailOnline, detailOut, findOnline, orderIn, patchIn, PHONE, readOnline } from './doc.js';
import { cancelOnline, createOnline, type Done, messagesOnline, noteOnline, paymentOnline, txOf, updateOnline } from './ghi.js';
import { placeOf } from './noi-don.js';
import { complain, fileIn, FILES_BODY_LIMIT, messageIn } from './tep.js';

const BASE = '/api/v1/kiot/don-online/bot', REF = z.string().trim().min(1).max(100), EVENT = z.string().trim().min(1, 'Gửi event_id (mã sự kiện bên bot)').max(100);
const ofRef = async (ctx: ActionContext, i: { ref: string }) => (await findOnline(txOf(ctx), ctx.tenant.id, i.ref)).branch || null;
const auth = { permission: 'kiot:don-online-bot' } as const, read = { ...auth, effect: 'read', idempotency: 'natural' } as const, write = { ...auth, effect: 'write', idempotency: 'natural' } as const, files = { sideEffects: ['documents' as const] };
const get = (path: string) => ({ http: { method: 'GET', path: `${BASE}${path}` }, mcp: false, ai: 'deny' }) as const, post = (path: string) => ({ http: { method: 'POST', path: `${BASE}${path}`, bodyLimit: FILES_BODY_LIMIT }, mcp: false, ai: 'deny' }) as const;
const ACTIONS = z.array(z.enum(['update', 'cancel', 'payment', 'complaint', 'messages', 'note']));
/** `actions`: việc bot được làm lúc này; `applied` false kèm `request_id`: đang chờ cửa hàng duyệt. */
const botOut = z.object({ order: detailOut, actions: ACTIONS, applied: z.boolean(), replayed: z.boolean(), request_id: z.string().nullable(), complaint_id: z.string().nullable() });
async function reply(ctx: ActionContext, id: string, r: Done & { complaint_id?: string }): Promise<z.infer<typeof botOut>> {
  const order = await detailOnline(txOf(ctx), ctx.tenant.id, id);
  return { order, actions: [...onlineBotActions(order.status)], applied: r.applied, replayed: r.replayed ?? false, request_id: r.request_id ?? null, complaint_id: r.complaint_id ?? null };
}
const evidence = { objectType: 'kiot.online-order', objectId: (i: { ref: string }) => i.ref };
const run = <I extends { ref: string }>(work: (ctx: ActionContext, id: string, i: I) => Promise<Done & { complaint_id?: string }>) => async (ctx: ActionContext, i: I) => { const { id } = await findOnline(txOf(ctx), ctx.tenant.id, i.ref); return reply(ctx, id, await work(ctx, id, i)); };

export const botCreateAction = defineAction({ id: 'kiot.online-bot.create', title: 'Bot: khách chốt đơn', ...write, ...files, expose: post('/don'), branchOf: async (_ctx, i) => i.branch ?? null,
  input: orderIn.extend({ branch: z.string().trim().max(32).optional(), /** true: vào hàng chờ chia, branch chỉ là cửa hàng đã báo giá */ dispatch: z.boolean().default(false), external_ref: z.string().trim().min(1, 'Gửi mã đơn bên bot (external_ref)').max(100),
    source: z.string().trim().min(1).max(32).refine((s) => s.toLowerCase() !== ONLINE_MANUAL, 'Nguồn "tay" dành cho đơn nhân viên lập').default('BOT'), page_name: z.string().trim().max(100).optional(), agent_name: z.string().trim().max(100).optional(), messages: z.array(messageIn).max(300).default([]) }),
  output: botOut.extend({ created: z.boolean() }), evidence: { objectType: 'kiot.online-order', objectId: (i) => `${i.source}:${i.external_ref}` },
  async handler(ctx, { branch, dispatch, source, ...i }) {
    const r = await createOnline(ctx, { ...i, source: source.toUpperCase() }, await placeOf(txOf(ctx), ctx.tenant.id, branch, dispatch), 'bot');
    return { ...(await reply(ctx, r.id, { applied: r.created, replayed: !r.created })), created: r.created };
  } });
export const botOrderAction = defineAction({ id: 'kiot.online-bot.get', title: 'Bot: một đơn và việc được làm lúc này', ...read, branchOf: ofRef, expose: get('/don/:ref'), input: z.object({ ref: REF }), output: botOut, handler: run(async () => ({ applied: false })) });
export const botOrdersAction = defineAction({ id: 'kiot.online-bot.list', title: 'Bot: các đơn của một số điện thoại', ...read, expose: get('/don'), input: z.object({ phone: PHONE, limit: z.coerce.number().int().min(1).max(50).default(10) }),
  output: z.object({ orders: z.array(z.object({ code: z.string(), external_ref: z.string().nullable(), status: z.string(), actions: ACTIONS, created_at: z.string() })) }),
  async handler(ctx, i) {
    const scope = ctx.branchScope, ids = (await sql<{ id: string }>`SELECT id::text FROM kiot_online_order WHERE tenant_id = ${ctx.tenant.id}::bigint AND phone = ${i.phone} AND (${scope === null} OR chi_nhanh = ANY(${[...(scope ?? [])]}::text[])) ORDER BY kiot_online_order.id DESC LIMIT ${i.limit}`.execute(txOf(ctx))).rows, orders = [];
    for (const { id } of ids) { const o = await readOnline(txOf(ctx), ctx.tenant.id, id); orders.push({ code: o.code, external_ref: o.external_ref, status: o.status, actions: [...onlineBotActions(o.status)], created_at: o.created_at }); }
    return { orders };
  } });
export const botUpdateAction = defineAction({ id: 'kiot.online-bot.update', title: 'Bot: khách sửa đơn', ...write, ...files, branchOf: ofRef, expose: post('/don/:ref/sua'), input: z.object({ ref: REF, event_id: EVENT, patch: patchIn }), output: botOut, evidence, handler: run((ctx, id, i) => updateOnline(ctx, id, i.patch, 'bot', i.event_id)) });
export const botCancelAction = defineAction({ id: 'kiot.online-bot.cancel', title: 'Bot: khách huỷ đơn', ...write, ...files, branchOf: ofRef, expose: post('/don/:ref/huy'), input: z.object({ ref: REF, event_id: EVENT, reason: z.string().trim().min(1).max(500).default('Khách huỷ qua bot') }), output: botOut, evidence, handler: run((ctx, id, i) => cancelOnline(ctx, id, 'customer', i.reason, 'bot', i.event_id)) });
export const botNoteAction = defineAction({ id: 'kiot.online-bot.note', title: 'Bot: khách nhắn thêm cho cửa hàng', ...write, ...files, branchOf: ofRef, expose: post('/don/:ref/nhan'), input: z.object({ ref: REF, event_id: EVENT, text: z.string().trim().min(1).max(2000) }), output: botOut, evidence, handler: run((ctx, id, i) => noteOnline(ctx, id, i.text, 'bot', 'info', i.event_id)) });
export const botMessagesAction = defineAction({ id: 'kiot.online-bot.messages', title: 'Bot: gửi thêm đoạn hội thoại', ...write, ...files, branchOf: ofRef, expose: post('/don/:ref/hoi-thoai'), input: z.object({ ref: REF, event_id: EVENT, messages: z.array(messageIn).min(1).max(300) }), output: botOut, evidence, handler: run((ctx, id, i) => messagesOnline(ctx, id, i.messages, i.event_id)) });
export const botPaymentAction = defineAction({ id: 'kiot.online-bot.payment', title: 'Bot: khách báo đã chuyển khoản', ...write, ...files, branchOf: ofRef, expose: post('/don/:ref/chuyen-khoan'),
  input: z.object({ ref: REF, event_id: EVENT, amount: z.string().regex(/^\d{1,12}(\.\d{1,2})?$/).refine((s) => /[1-9]/.test(s), 'Số tiền phải lớn hơn 0'), reference: z.string().trim().max(100).default(''), method: z.string().trim().max(40).default('transfer'), note: z.string().trim().max(500).default(''), file: fileIn.optional() }), output: botOut, evidence,
  handler: run((ctx, id, { ref: _r, event_id, ...p }) => paymentOnline(ctx, id, p, event_id)) });
export const botComplaintAction = defineAction({ id: 'kiot.online-bot.complaint', title: 'Bot: khách khiếu nại', ...write, ...files, branchOf: ofRef, expose: post('/don/:ref/khieu-nai'), input: z.object({ ref: REF, event_id: EVENT, kind: z.enum(COMPLAINT_KINDS).default('other'), content: z.string().trim().min(1).max(3000), files: z.array(fileIn).max(10).default([]) }), output: botOut, evidence,
  handler: run((ctx, id, i) => complain(ctx, id, i, 'bot', i.event_id)) });
/** Bot giữ `cursor` rồi hỏi tiếp; mặc định chỉ việc của cửa hàng vì việc của mình bot đã biết. */
// [2026-12-28 08:51 AM Johnny Chu - Chu Hoàng Anh] L2-MOC-BOT — mốc là `moc` (thứ tự commit, 0282), không phải id: id cấp lúc ghi, giao dịch commit trễ sẽ nằm dưới mốc bot đã qua.
export const botUpdatesAction = defineAction({ id: 'kiot.online-bot.updates', title: 'Bot: có gì mới từ mốc đã nhận', ...read, expose: get('/moi'), input: z.object({ since: z.string().regex(/^\d{1,18}$/).default('0'), limit: z.coerce.number().int().min(1).max(200).default(50) }),
  output: z.object({ events: z.array(z.object({ id: z.string(), code: z.string(), external_ref: z.string().nullable(), status: z.string(), kind: z.string(), data: z.record(z.string(), z.unknown()), at: z.string() })), cursor: z.string(), more: z.boolean() }),
  async handler(ctx, i) {
    const scope = ctx.branchScope, rows = (await sql<{ id: string; moc: string; code: string; external_ref: string | null; status: string; kind: string; data: Record<string, unknown>; at: Date }>`SELECT e.id::text, e.moc::text, o.code, o.external_ref, o.status, e.kind, e.data, e.created_at AS at FROM kiot_online_event e JOIN kiot_online_order o ON o.id = e.online_id AND o.tenant_id = e.tenant_id
      WHERE e.tenant_id = ${ctx.tenant.id}::bigint AND e.side = 'shop' AND e.moc > ${i.since}::bigint AND (${scope === null} OR o.chi_nhanh = ANY(${[...(scope ?? [])]}::text[])) ORDER BY e.moc LIMIT ${i.limit + 1}`.execute(txOf(ctx))).rows, page = rows.slice(0, i.limit);
    return { events: page.map(({ moc: _m, ...e }) => ({ ...e, at: e.at.toISOString() })), cursor: page.at(-1)?.moc ?? i.since, more: rows.length > i.limit };
  } });
export const ONLINE_BOT_ACTIONS = [botCreateAction, botOrderAction, botOrdersAction, botUpdateAction, botCancelAction, botNoteAction, botMessagesAction, botPaymentAction, botComplaintAction, botUpdatesAction];
