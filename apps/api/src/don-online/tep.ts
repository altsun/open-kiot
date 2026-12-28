// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 11:12 PM Johnny Chu - Chu Hoàng Anh] L2-ONLINE — đơn online: ảnh, tệp và đoạn hội thoại khách gửi qua bot, khiếu nại. Tệp vào kho tệp của lõi. Khác open-ketoan: bot phải gửi nội dung ảnh, máy chủ không tải theo đường dẫn lạ.
import { sql } from 'kysely';
import { z } from 'zod';
import type { ActionContext } from '@bizcity/platform/core/actions';
import { documents } from '@bizcity/platform/core/documents';
import { Errors } from '@bizcity/platform/core/errors';
import { qrImageType, type OnlineSide } from '@open-kiot/retail-kernel';
import type { Tx } from '../ban-hang/nap.js';
import { refOf } from './doc.js';
import { type Done, lock, log, txOf } from './ghi.js';

const MAX = 3 * 1024 * 1024;
/** 10 ảnh 3MB dạng base64. */
export const FILES_BODY_LIMIT = 45 * 1024 * 1024;
export const fileIn = z.object({ name: z.string().trim().min(1).max(200).default('anh.jpg'), data: z.string().max(Math.ceil(MAX / 3) * 4 + 4).regex(/^[A-Za-z0-9+/]+={0,2}$/, 'Tệp gửi dạng base64') });
export type FileIn = z.infer<typeof fileIn>;
export const messageIn = z.object({ id: z.string().trim().min(1).max(100), at: z.string().datetime({ offset: true }), sender: z.enum(['customer', 'bot', 'staff']).default('customer'), text: z.string().max(5000).default(''), file: fileIn.optional() });
export type MessageIn = z.infer<typeof messageIn>;

/** Ảnh JPG, PNG, WEBP, GIF hoặc PDF, xét theo nội dung. */
export async function attachFile(ctx: ActionContext, onlineId: string, f: FileIn, kind: string): Promise<string> {
  const data = Buffer.from(f.data, 'base64'), type = qrImageType(data) ?? (data.subarray(0, 5).toString('latin1') === '%PDF-' ? 'application/pdf' : null);
  if (!data.length || data.length > MAX) throw Errors.validation(`Tệp ${f.name} rỗng hoặc quá 3MB`, { code: 'ONLINE_FILE' });
  if (!type) throw Errors.validation(`Tệp ${f.name}: chỉ nhận ảnh JPG, PNG, WEBP, GIF hoặc PDF`, { code: 'ONLINE_FILE' });
  return String((await ctx.documents.attach(refOf(onlineId) as never, { fileName: f.name, contentType: type, data }, { kind })).id);
}
/** Ghi tin nhắn, gửi lại cùng mã tin thì bỏ qua. Trả số tin mới. */
export async function saveMessages(ctx: ActionContext, onlineId: string, list: readonly MessageIn[]): Promise<number> {
  const tx = txOf(ctx), t = ctx.tenant.id;
  const had = new Set((await sql<{ r: string }>`SELECT message_ref AS r FROM kiot_online_message WHERE tenant_id = ${t}::bigint AND online_id = ${onlineId}::bigint AND message_ref = ANY(${list.map((m) => m.id)}::text[])`.execute(tx)).rows.map((x) => x.r));
  let added = 0;
  for (const m of list) {
    if (had.has(m.id)) continue;
    had.add(m.id);
    const file = m.file ? await attachFile(ctx, onlineId, m.file, 'hoi-thoai') : null;
    await sql`INSERT INTO kiot_online_message (tenant_id, online_id, message_ref, sent_at, sender, text, attachment_id) VALUES (${t}::bigint, ${onlineId}::bigint, ${m.id}, ${m.at}::timestamptz, ${m.sender}, ${m.text}, ${file}::bigint)`.execute(tx);
    added++;
  }
  return added;
}
/** Tệp của đúng đơn này; mã tệp của chứng từ khác thì coi như không có. */
export async function readFile(tx: Tx, t: string, onlineId: string, fileId: string): Promise<{ name: string; content_type: string; data: string }> {
  if (!(await documents.attachments(tx as never, t, refOf(onlineId))).some((f) => String(f.id) === fileId)) throw Errors.notFound(`tệp ${fileId}`);
  const f = await documents.readAttachment(tx as never, t, fileId);
  return { name: f.fileName, content_type: f.contentType, data: f.data.toString('base64') };
}

export async function complain(ctx: ActionContext, onlineId: string, c: { kind: string; content: string; files: FileIn[] }, side: OnlineSide, eventRef: string): Promise<Done & { complaint_id?: string }> {
  const tx = txOf(ctx), t = ctx.tenant.id, o = await lock(ctx, onlineId);
  const seen = (await sql`SELECT 1 FROM kiot_online_event WHERE tenant_id = ${t}::bigint AND event_ref = ${eventRef}`.execute(tx)).rows.length;
  if (seen) return { applied: false, replayed: true };
  if (o.status !== 'shipping' && o.status !== 'done') throw Errors.conflict(`Đơn ${o.code} chưa giao: khách nhắn thêm hoặc sửa đơn, chưa nhận khiếu nại`, { code: 'ONLINE_STATUS', status: o.status });
  const files: string[] = [];
  for (const f of c.files) files.push(await attachFile(ctx, onlineId, f, 'khieu-nai'));
  const id = (await sql<{ id: string }>`INSERT INTO kiot_online_complaint (tenant_id, online_id, kind, content, attachment_ids) VALUES (${t}::bigint, ${onlineId}::bigint, ${c.kind}, ${c.content}, ${files}::bigint[]) RETURNING id::text`.execute(tx)).rows[0]!.id;
  await log(ctx, onlineId, 'complaint', side, { complaint_id: id, kind: c.kind, text: c.content }, eventRef);
  return { applied: true, complaint_id: id };
}
export async function handleComplaint(ctx: ActionContext, onlineId: string, id: string, status: 'processing' | 'resolved', result: string): Promise<Done> {
  const tx = txOf(ctx), t = ctx.tenant.id;
  await lock(ctx, onlineId);
  if (status === 'resolved' && result.length < 3) throw Errors.validation('Ghi kết quả xử lý (ít nhất 3 ký tự) trước khi đóng khiếu nại', { code: 'ONLINE_RESULT', field: 'result' });
  const { rows } = await sql`UPDATE kiot_online_complaint SET status = ${status}, result = CASE WHEN ${result} = '' THEN result ELSE ${result} END, updated_by = ${ctx.actor.id}, updated_at = now()
    WHERE tenant_id = ${t}::bigint AND id = ${id}::bigint AND online_id = ${onlineId}::bigint AND status <> 'resolved' RETURNING id`.execute(tx);
  if (!rows.length) {
    if ((await sql`SELECT 1 FROM kiot_online_complaint WHERE tenant_id = ${t}::bigint AND id = ${id}::bigint AND online_id = ${onlineId}::bigint`.execute(tx)).rows.length) throw Errors.conflict('Khiếu nại này đã xong', { code: 'ONLINE_COMPLAINT_DONE' });
    throw Errors.notFound(`khiếu nại ${id}`);
  }
  await log(ctx, onlineId, 'complaint_updated', 'shop', { complaint_id: id, status, reason: result });
  return { applied: true };
}
/** Mở chi tiết thì mọi phản hồi tới lúc này coi là đã xem. */
export async function markSeen(ctx: ActionContext, onlineId: string): Promise<{ changed: boolean }> {
  const { rows } = await sql`UPDATE kiot_online_order o SET seen_event_id = e.last FROM (SELECT max(id) AS last FROM kiot_online_event WHERE tenant_id = ${ctx.tenant.id}::bigint AND online_id = ${onlineId}::bigint) e
    WHERE o.tenant_id = ${ctx.tenant.id}::bigint AND o.id = ${onlineId}::bigint AND o.seen_event_id < e.last RETURNING o.id`.execute(txOf(ctx));
  return { changed: rows.length > 0 };
}
