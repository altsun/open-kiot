// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 11:12 PM Johnny Chu - Chu Hoàng Anh] L2-ONLINE — đơn online: phần ghi. Mỗi việc khoá đơn, đổi đơn và ghi nhật ký trong một giao dịch; lệnh của bot mang mã sự kiện, gửi lại không làm lại. Theo open-ketoan modules/pos/api/online-orders.ts.
import { sql } from 'kysely';
import type { ActionContext } from '@bizcity/platform/core/actions';
import { Errors } from '@bizcity/platform/core/errors';
import { ONLINE_CANCEL_LABEL, ONLINE_STATUS_LABEL, onlineAcceptedCancel, onlineCancelKinds, onlineCode, onlineEditable, onlineMayGo, onlineOpen, type OnlineCancelKind, type OnlineSide, type OnlineStatus } from '@open-kiot/retail-kernel';
import { ONLINE_ORDERS_KEY, switchOn } from '../ban-hang/cai-dat.js';
import type { Tx } from '../ban-hang/nap.js';
import type { OrderIn, Patch } from './doc.js';
import { attachFile, type FileIn, type MessageIn, saveMessages } from './tep.js';

export const txOf = (ctx: ActionContext) => ctx.data.tx as unknown as Tx;
export interface Locked { id: string; code: string; status: OnlineStatus; branch: string; waiting: boolean }
/** `replayed`: mã sự kiện đã nhận trước đó. `request_id`: đơn đang giao nên thành yêu cầu chờ cửa hàng duyệt. */
export interface Done { applied: boolean; replayed?: boolean; request_id?: string }
const REPLAYED: Done = { applied: false, replayed: true };

export async function lock(ctx: ActionContext, id: string): Promise<Locked> {
  const r = (await sql<Locked>`SELECT id::text, code, status, chi_nhanh AS branch, waiting FROM kiot_online_order WHERE tenant_id = ${ctx.tenant.id}::bigint AND id = ${id}::bigint FOR UPDATE`.execute(txOf(ctx))).rows[0];
  if (!r) throw Errors.notFound(`đơn online ${id}`);
  return r;
}
export async function log(ctx: ActionContext, id: string, kind: string, side: OnlineSide, data: Record<string, unknown> = {}, eventRef?: string): Promise<string> {
  return (await sql<{ id: string }>`INSERT INTO kiot_online_event (tenant_id, online_id, kind, side, data, event_ref, actor, actor_name)
    VALUES (${ctx.tenant.id}::bigint, ${id}::bigint, ${kind}, ${side}, ${JSON.stringify(data)}::jsonb, ${eventRef ?? null}, ${ctx.actor.id}, ${ctx.actor.name ?? ''}) RETURNING id::text`.execute(txOf(ctx))).rows[0]!.id;
}
async function replayed(ctx: ActionContext, id: string, eventRef?: string): Promise<boolean> {
  if (!eventRef) return false;
  const r = (await sql<{ o: string }>`SELECT online_id::text AS o FROM kiot_online_event WHERE tenant_id = ${ctx.tenant.id}::bigint AND event_ref = ${eventRef}`.execute(txOf(ctx))).rows[0];
  if (r && r.o !== id) throw Errors.conflict(`Mã sự kiện ${eventRef} đã dùng cho đơn khác`, { code: 'ONLINE_EVENT_REUSED' });
  return r !== undefined;
}
const word = (s: OnlineStatus) => ONLINE_STATUS_LABEL[s].toLowerCase();
const refuse = (o: Locked, why: string) => Errors.conflict(`Đơn ${o.code} ${o.status === 'done' || o.status === 'cancelled' ? word(o.status) : `đang ở bước ${word(o.status)}`}: ${why}`, { code: 'ONLINE_STATUS', status: o.status });
const notWaiting = (o: Locked) => { if (o.waiting) throw Errors.conflict(`Đơn ${o.code} đang chờ chia cho cửa hàng`, { code: 'ONLINE_WAITING' }); };

export interface CreateIn extends OrderIn { source: string; external_ref?: string | undefined; page_name?: string | undefined; agent_name?: string | undefined; messages?: MessageIn[] | undefined }
/** Lập đơn. Gửi lại cùng nguồn và mã đơn bên bot thì trả đơn đã có, chỉ ghi thêm tin nhắn mới. `auto` = tên người bật tự chia. */
export async function createOnline(ctx: ActionContext, i: CreateIn, at: { branch: string; waiting: boolean; auto?: string }, side: OnlineSide): Promise<{ id: string; created: boolean }> {
  const tx = txOf(ctx), t = ctx.tenant.id, day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date());
  // một khoá cho cả việc cấp số và việc nhận trùng mã đơn bên bot
  await sql`SELECT pg_advisory_xact_lock(hashtextextended(${`kiot.online:${t}`}, 0))`.execute(tx);
  const old = i.external_ref ? (await sql<{ id: string }>`SELECT id::text FROM kiot_online_order WHERE tenant_id = ${t}::bigint AND source = ${i.source} AND external_ref = ${i.external_ref}`.execute(tx)).rows[0] : undefined;
  if (old) {
    const added = await saveMessages(ctx, old.id, i.messages ?? []);
    if (added) await log(ctx, old.id, 'messages', side, { count: added });
    return { id: old.id, created: false };
  }
  if (!(await switchOn(tx, t, ONLINE_ORDERS_KEY))) throw Errors.conflict('Cửa hàng đang tắt đơn online. Bật ở Thiết lập, mục Đơn online.', { code: 'ONLINE_OFF' }); // L2-ONLINE-TAB; đơn đã có thì gửi lại vẫn nhận
  const prefix = onlineCode(day, 0).slice(0, 8);
  const seq = (await sql<{ n: number }>`SELECT coalesce(max(substr(code, 9)::int), 0) + 1 AS n FROM kiot_online_order WHERE tenant_id = ${t}::bigint AND code LIKE ${`${prefix}%`}`.execute(tx)).rows[0]!.n;
  const code = onlineCode(day, seq);
  const id = (await sql<{ id: string }>`INSERT INTO kiot_online_order (tenant_id, code, chi_nhanh, waiting, source, external_ref, customer_name, phone, address, note, ship_fee, lines, page_name, agent_name, assigned_at, assigned_by_name, assigned_auto, created_by, created_by_name)
    VALUES (${t}::bigint, ${code}, ${at.branch}, ${at.waiting}, ${i.source}, ${i.external_ref ?? null}, ${i.customer_name}, ${i.phone}, ${i.address}, ${i.note}, ${i.ship_fee}::numeric, ${JSON.stringify(i.lines)}::jsonb, ${i.page_name ?? ''}, ${i.agent_name ?? ''},
      ${at.auto === undefined ? null : new Date()}, ${at.auto ?? ''}, ${at.auto !== undefined}, ${ctx.actor.id}, ${ctx.actor.name ?? ''}) RETURNING id::text`.execute(tx)).rows[0]!.id;
  const messages = await saveMessages(ctx, id, i.messages ?? []);
  const first = await log(ctx, id, 'created', side, { code, source: i.source, messages });
  await sql`UPDATE kiot_online_order SET seen_event_id = ${first}::bigint WHERE tenant_id = ${t}::bigint AND id = ${id}::bigint`.execute(tx);
  if (at.auto !== undefined) await log(ctx, id, 'assigned', 'shop', { from: '', to: at.branch, auto: true, by: at.auto });
  return { id, created: true };
}

const FIELDS = ['customer_name', 'phone', 'address', 'note', 'ship_fee', 'lines'] as const;
/** Ghi phần sửa; trả các trường thật sự đổi. So bằng CSDL nên "30000" và "30000.00" là một. */
async function patchOrder(ctx: ActionContext, id: string, p: Patch): Promise<Record<string, { from: unknown; to: unknown }>> {
  const tx = txOf(ctx), t = ctx.tenant.id;
  const read = async () => (await sql<Record<string, unknown>>`SELECT customer_name, phone, address, note, ship_fee::text, lines FROM kiot_online_order WHERE tenant_id = ${t}::bigint AND id = ${id}::bigint`.execute(tx)).rows[0]!;
  const from = await read();
  await sql`UPDATE kiot_online_order SET customer_name = coalesce(${p.customer_name ?? null}, customer_name), phone = coalesce(${p.phone ?? null}, phone), address = coalesce(${p.address ?? null}, address), note = coalesce(${p.note ?? null}, note),
      ship_fee = coalesce(${p.ship_fee ?? null}::numeric, ship_fee), lines = coalesce(${p.lines ? JSON.stringify(p.lines) : null}::jsonb, lines), updated_at = now() WHERE tenant_id = ${t}::bigint AND id = ${id}::bigint`.execute(tx);
  const to = await read();
  return Object.fromEntries(FIELDS.filter((k) => JSON.stringify(from[k]) !== JSON.stringify(to[k])).map((k) => [k, { from: from[k], to: to[k] }]));
}
async function ask(ctx: ActionContext, id: string, kind: 'update' | 'cancel', payload: Record<string, unknown>, eventRef?: string): Promise<Done> {
  const r = (await sql<{ id: string }>`INSERT INTO kiot_online_request (tenant_id, online_id, kind, payload) VALUES (${ctx.tenant.id}::bigint, ${id}::bigint, ${kind}, ${JSON.stringify(payload)}::jsonb) RETURNING id::text`.execute(txOf(ctx))).rows[0]!;
  await log(ctx, id, 'request', 'bot', { request_id: r.id, kind, payload }, eventRef);
  return { applied: false, request_id: r.id };
}
export async function updateOnline(ctx: ActionContext, id: string, p: Patch, side: OnlineSide, eventRef?: string): Promise<Done> {
  const o = await lock(ctx, id);
  if (await replayed(ctx, id, eventRef)) return REPLAYED;
  if (!Object.values(p).some((v) => v !== undefined)) throw Errors.validation('Gửi ít nhất một trường cần sửa', { code: 'ONLINE_NO_CHANGE' });
  if (o.status === 'shipping' && side === 'bot') return ask(ctx, id, 'update', p, eventRef);
  if (!onlineEditable(o.status)) throw refuse(o, o.status === 'shipping' ? 'khách xin sửa qua bot thì duyệt yêu cầu' : 'không sửa được');
  if (side === 'shop') notWaiting(o);
  const changes = await patchOrder(ctx, id, p);
  if (!Object.keys(changes).length) return { applied: false };
  await log(ctx, id, changes.lines ? 'lines_changed' : 'updated', side, { changes }, eventRef);
  return { applied: true };
}

async function close(ctx: ActionContext, o: Locked, kind: OnlineCancelKind, reason: string): Promise<void> {
  const tx = txOf(ctx), t = ctx.tenant.id;
  await sql`UPDATE kiot_online_order SET status = 'cancelled', cancel_kind = ${kind}, cancel_reason = ${reason}, status_at = now(), updated_at = now() WHERE tenant_id = ${t}::bigint AND id = ${o.id}::bigint`.execute(tx);
  await dropRequests(ctx, o.id, 'Đơn đã huỷ');
}
const dropRequests = (ctx: ActionContext, id: string, note: string) => sql`UPDATE kiot_online_request SET status = 'rejected', note = ${note}, resolved_by = ${ctx.actor.id}, resolved_at = now()
  WHERE tenant_id = ${ctx.tenant.id}::bigint AND online_id = ${id}::bigint AND status = 'open'`.execute(txOf(ctx));
export async function cancelOnline(ctx: ActionContext, id: string, kind: OnlineCancelKind, reason: string, side: OnlineSide, eventRef?: string): Promise<Done> {
  const o = await lock(ctx, id);
  if (await replayed(ctx, id, eventRef)) return REPLAYED;
  if (o.status === 'cancelled') return { applied: false };
  if (side === 'bot' && o.status === 'shipping') return ask(ctx, id, 'cancel', { reason }, eventRef);
  if (!onlineOpen(o.status)) throw refuse(o, 'khách trả hàng thì lập phiếu trả');
  if (!onlineCancelKinds(o.status).includes(kind)) {
    throw Errors.validation(kind === 'bom' ? 'Đơn chưa xác nhận, chưa giao: chọn "Khách huỷ", không tính bom' : 'Đơn đang giao mà khách không nhận: chọn "Khách bom hàng"', { code: 'ONLINE_CANCEL_KIND', status: o.status });
  }
  await close(ctx, o, kind, reason);
  await log(ctx, id, 'cancelled', side, { kind, label: ONLINE_CANCEL_LABEL[kind], reason, from: o.status }, eventRef);
  return { applied: true };
}

export async function moveOnline(ctx: ActionContext, id: string, to: 'confirmed' | 'shipping'): Promise<Done> {
  const o = await lock(ctx, id);
  notWaiting(o);
  if (o.status === to) return { applied: false };
  if (!onlineMayGo(o.status, to)) throw refuse(o, `không chuyển sang ${word(to)}`);
  await sql`UPDATE kiot_online_order SET status = ${to}, status_at = now(), updated_at = now() WHERE tenant_id = ${ctx.tenant.id}::bigint AND id = ${id}::bigint`.execute(txOf(ctx));
  await log(ctx, id, to, 'shop', { from: o.status });
  return { applied: true };
}
/** Hẹn lại: đơn giữ bước đang ở, không tính bom. */
export async function rescheduleOnline(ctx: ActionContext, id: string, at: string, note: string): Promise<Done> {
  const o = await lock(ctx, id);
  notWaiting(o);
  if (!onlineEditable(o.status)) throw refuse(o, 'chỉ hẹn lại đơn mới hoặc đã xác nhận');
  if (Date.parse(at) <= Date.now()) throw Errors.validation('Giờ hẹn phải sau lúc này', { code: 'ONLINE_APPOINTMENT', field: 'at' });
  await sql`UPDATE kiot_online_order SET appointment_at = ${at}::timestamptz, appointment_note = ${note}, updated_at = now() WHERE tenant_id = ${ctx.tenant.id}::bigint AND id = ${id}::bigint`.execute(txOf(ctx));
  await log(ctx, id, 'rescheduled', 'shop', { at: new Date(at).toISOString(), note });
  return { applied: true };
}

/** Cửa hàng nhận hoặc từ chối yêu cầu khách gửi lúc đơn đang giao. */
export async function resolveRequest(ctx: ActionContext, id: string, requestId: string, accept: boolean, note: string): Promise<Done> {
  const tx = txOf(ctx), t = ctx.tenant.id, o = await lock(ctx, id);
  const r = (await sql<{ kind: string; payload: Record<string, unknown>; status: string }>`SELECT kind, payload, status FROM kiot_online_request WHERE tenant_id = ${t}::bigint AND id = ${requestId}::bigint AND online_id = ${id}::bigint`.execute(tx)).rows[0];
  if (!r) throw Errors.notFound(`yêu cầu ${requestId}`);
  if (r.status !== 'open') throw Errors.conflict('Yêu cầu này đã xử lý', { code: 'ONLINE_REQUEST_DONE' });
  await sql`UPDATE kiot_online_request SET status = ${accept ? 'accepted' : 'rejected'}, note = ${note}, resolved_by = ${ctx.actor.id}, resolved_at = now() WHERE tenant_id = ${t}::bigint AND id = ${requestId}::bigint`.execute(tx);
  await log(ctx, id, 'request_resolved', 'shop', { request_id: requestId, kind: r.kind, accepted: accept, note });
  if (!accept) return { applied: true };
  if (!onlineOpen(o.status)) throw refuse(o, 'yêu cầu không còn áp dụng');
  if (r.kind === 'update') await log(ctx, id, 'updated', 'shop', { changes: await patchOrder(ctx, id, r.payload as Patch), request_id: requestId });
  else {
    const kind = onlineAcceptedCancel(o.status), reason = String(r.payload.reason ?? '') || 'Khách xin huỷ khi đang giao';
    await close(ctx, o, kind, reason);
    await log(ctx, id, 'cancelled', 'shop', { kind, label: ONLINE_CANCEL_LABEL[kind], reason, from: o.status, request_id: requestId });
  }
  return { applied: true };
}

/** Khách nhắn thêm (bot), hoặc cửa hàng báo khách; không đổi đơn. */
export async function noteOnline(ctx: ActionContext, id: string, text: string, side: OnlineSide, topic: string, eventRef?: string): Promise<Done> {
  await lock(ctx, id);
  if (await replayed(ctx, id, eventRef)) return REPLAYED;
  await log(ctx, id, side === 'bot' ? 'note' : 'shop_notice', side, { text, topic }, eventRef);
  return { applied: true };
}
export async function messagesOnline(ctx: ActionContext, id: string, list: MessageIn[], eventRef: string): Promise<Done> {
  await lock(ctx, id);
  if (await replayed(ctx, id, eventRef)) return REPLAYED;
  const count = await saveMessages(ctx, id, list);
  await log(ctx, id, 'messages', 'bot', { count }, eventRef);
  return { applied: count > 0 };
}
/** Khách báo đã chuyển khoản: giữ để thu ngân đối chiếu lúc thu tiền, không phải tiền đã thu. */
export async function paymentOnline(ctx: ActionContext, id: string, p: { amount: string; reference: string; method: string; note: string; file?: FileIn | undefined }, eventRef: string): Promise<Done> {
  const o = await lock(ctx, id);
  if (await replayed(ctx, id, eventRef)) return REPLAYED;
  if (!onlineOpen(o.status)) throw refuse(o, 'không nhận báo chuyển khoản');
  const { file, ...rest } = p, notice = { ...rest, file_id: file ? await attachFile(ctx, id, file, 'chuyen-khoan') : null, at: new Date().toISOString() };
  await sql`UPDATE kiot_online_order SET payment_notice = ${JSON.stringify(notice)}::jsonb, updated_at = now() WHERE tenant_id = ${ctx.tenant.id}::bigint AND id = ${id}::bigint`.execute(txOf(ctx));
  await log(ctx, id, 'payment_notice', 'bot', notice, eventRef);
  return { applied: true };
}
