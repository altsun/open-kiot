// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 11:12 PM Johnny Chu - Chu Hoàng Anh] L2-ONLINE — đơn online: khuôn dữ liệu và phần đọc (danh sách có số đếm, chi tiết có hội thoại, nhật ký, khiếu nại, yêu cầu). Theo open-ketoan modules/pos/api/online-orders.ts.
import { sql } from 'kysely';
import { z } from 'zod';
import { documents } from '@bizcity/platform/core/documents';
import { Errors } from '@bizcity/platform/core/errors';
import { ONLINE_FEEDBACK } from '@open-kiot/retail-kernel';
import { money } from '../ban-hang/doc.js';
import type { Tx } from '../ban-hang/nap.js';

export const STATUSES = ['new', 'confirmed', 'shipping', 'done', 'cancelled'] as const, CANCEL_KINDS = ['customer', 'bom', 'shop'] as const;
export const COMPLAINT_KINDS = ['wrong_item', 'missing', 'damaged', 'late', 'attitude', 'other'] as const;
const DEC = z.string().regex(/^\d{1,12}(\.\d{1,2})?$/, 'Số thập phân dạng chuỗi, không âm'), QTY = z.string().regex(/^\d{1,9}(\.\d{1,3})?$/).refine((s) => /[1-9]/.test(s), 'Số lượng phải lớn hơn 0');
export const PHONE = z.string().trim().regex(/^0\d{9,10}$/, 'Số điện thoại 10–11 số, bắt đầu bằng 0');
export const lineIn = z.object({ sku: z.string().trim().min(1).max(64), name: z.string().trim().max(300).default(''), unit: z.string().trim().max(40).default(''), qty: QTY, /** giá bot báo, chỉ để xem */ price: DEC.default('0') });
/** Phần khách, hàng của đơn: dùng cho lập và sửa. */
export const orderIn = z.object({ customer_name: z.string().trim().max(200).default(''), phone: PHONE, address: z.string().trim().max(500).default(''), note: z.string().trim().max(1000).default(''), ship_fee: DEC.default('0'), lines: z.array(lineIn).min(1, 'Đơn chưa có hàng').max(200) });
export type OrderIn = z.infer<typeof orderIn>;
/** Chỉ trường gửi lên mới đổi. */
export const patchIn = z.object({ customer_name: z.string().trim().max(200), phone: PHONE, address: z.string().trim().max(500), note: z.string().trim().max(1000), ship_fee: DEC, lines: z.array(lineIn).min(1).max(200) }).partial();
export type Patch = z.infer<typeof patchIn>;

export const orderOut = z.object({
  id: z.string(), code: z.string(), branch: z.string(), waiting: z.boolean(), source: z.string(), external_ref: z.string().nullable(), customer_name: z.string(), phone: z.string(), address: z.string(), note: z.string(), ship_fee: z.string(),
  /** item_id null = mã hàng không có trong danh mục, không đưa vào hoá đơn được */
  lines: z.array(z.object({ sku: z.string(), name: z.string(), unit: z.string(), qty: z.string(), price: z.string(), item_id: z.string().nullable() })),
  status: z.enum(STATUSES), status_at: z.string(), cancel_kind: z.enum(CANCEL_KINDS).nullable(), cancel_reason: z.string(), sale_id: z.string().nullable(), sale_no: z.string().nullable(),
  payment_notice: z.object({ amount: z.string(), reference: z.string(), method: z.string(), note: z.string(), file_id: z.string().nullable(), at: z.string() }).nullable(),
  appointment_at: z.string().nullable(), appointment_note: z.string(), page_name: z.string(), agent_name: z.string(), assigned_at: z.string().nullable(), assigned_by_name: z.string(), assigned_auto: z.boolean(),
  created_by_name: z.string(), created_at: z.string(),
  /** số lần số điện thoại này đã bom hàng ở đơn khác */
  bom_count: z.number(), open_requests: z.number(), open_complaints: z.number(), unseen: z.number(), last_feedback: z.string().nullable(),
});
export type OrderOut = z.infer<typeof orderOut>;
const file = z.object({ id: z.string(), name: z.string(), content_type: z.string() });
export const detailOut = orderOut.extend({
  messages: z.array(z.object({ id: z.string(), at: z.string(), sender: z.string(), text: z.string(), file: file.nullable() })),
  events: z.array(z.object({ id: z.string(), kind: z.string(), side: z.string(), data: z.record(z.string(), z.unknown()), actor_name: z.string(), at: z.string() })),
  complaints: z.array(z.object({ id: z.string(), kind: z.string(), content: z.string(), files: z.array(file), status: z.string(), result: z.string(), created_at: z.string() })),
  requests: z.array(z.object({ id: z.string(), kind: z.string(), payload: z.record(z.string(), z.unknown()), status: z.string(), note: z.string(), created_at: z.string() })),
});
export type DetailOut = z.infer<typeof detailOut>;

type Row = Omit<OrderOut, 'status_at' | 'appointment_at' | 'assigned_at' | 'created_at'> & { status_at: Date; appointment_at: Date | null; assigned_at: Date | null; created_at: Date };
const KINDS = [...ONLINE_FEEDBACK] as string[];
const NEW_FEEDBACK = sql`e.tenant_id = o.tenant_id AND e.online_id = o.id AND e.side = 'bot' AND e.kind = ANY(${KINDS}::text[]) AND e.id > o.seen_event_id`;
const OPEN_REQ = sql`SELECT count(*)::int FROM kiot_online_request q WHERE q.tenant_id = o.tenant_id AND q.online_id = o.id AND q.status = 'open'`;
const OPEN_COMPLAINT = sql`SELECT count(*)::int FROM kiot_online_complaint c WHERE c.tenant_id = o.tenant_id AND c.online_id = o.id AND c.status <> 'resolved'`;
const SELECT = sql`SELECT o.id::text, o.code, o.chi_nhanh AS branch, o.waiting, o.source, o.external_ref, o.customer_name, o.phone, o.address, o.note, o.ship_fee::text, o.status, o.status_at, o.cancel_kind, o.cancel_reason, s.doc_ref AS sale_id, s.sale_no, o.payment_notice,
    o.appointment_at, o.appointment_note, o.page_name, o.agent_name, o.assigned_at, o.assigned_by_name, o.assigned_auto, o.created_by_name, o.created_at,
    (SELECT jsonb_agg(l || jsonb_build_object('item_id', i.id) ORDER BY n) FROM jsonb_array_elements(o.lines) WITH ORDINALITY AS x(l, n) LEFT JOIN cc_items i ON i.tenant_id = o.tenant_id AND i.code = l->>'sku') AS lines,
    (SELECT count(*)::int FROM kiot_online_order b WHERE b.tenant_id = o.tenant_id AND b.phone = o.phone AND b.cancel_kind = 'bom' AND b.id <> o.id) AS bom_count,
    (${OPEN_REQ}) AS open_requests, (${OPEN_COMPLAINT}) AS open_complaints, (SELECT count(*)::int FROM kiot_online_event e WHERE ${NEW_FEEDBACK}) AS unseen,
    (SELECT e.kind FROM kiot_online_event e WHERE ${NEW_FEEDBACK} ORDER BY e.id DESC LIMIT 1) AS last_feedback
  FROM kiot_online_order o LEFT JOIN kiot_sale s ON s.id = o.sale_id AND s.tenant_id = o.tenant_id`;
const view = (r: Row): OrderOut => ({ ...r, ship_fee: money(r.ship_fee), status_at: r.status_at.toISOString(), appointment_at: r.appointment_at?.toISOString() ?? null, assigned_at: r.assigned_at?.toISOString() ?? null, created_at: r.created_at.toISOString() });

export async function readOnline(tx: Tx, t: string, id: string): Promise<OrderOut> {
  const r = (await sql<Row>`${SELECT} WHERE o.tenant_id = ${t}::bigint AND o.id = ${id}::bigint`.execute(tx)).rows[0];
  if (!r) throw Errors.notFound(`đơn online ${id}`);
  return view(r);
}
/** Mã OL… hoặc mã đơn bên bot → id. */
export async function findOnline(tx: Tx, t: string, ref: string): Promise<{ id: string; branch: string }> {
  const { rows } = await sql<{ id: string; branch: string }>`SELECT id::text, chi_nhanh AS branch FROM kiot_online_order WHERE tenant_id = ${t}::bigint AND (code = ${ref} OR external_ref = ${ref}) LIMIT 2`.execute(tx);
  if (!rows.length) throw Errors.notFound(`đơn online ${ref}`);
  if (rows.length > 1) throw Errors.conflict(`Mã ${ref} trùng nhiều đơn online: gửi mã OL… của đơn`, { code: 'ONLINE_REF_AMBIGUOUS' });
  return rows[0]!;
}
export const onlineBranch = async (tx: Tx, t: string, id: string): Promise<string | null> =>
  (await sql<{ b: string }>`SELECT chi_nhanh AS b FROM kiot_online_order WHERE tenant_id = ${t}::bigint AND id = ${id}::bigint`.execute(tx)).rows[0]?.b || null;

export const FILTERS = [...STATUSES, 'open', 'attention', 'feedback', 'any'] as const;
export const countsOut = z.object({ new: z.number(), confirmed: z.number(), shipping: z.number(), requests: z.number(), complaints: z.number(), feedback: z.number(), /** việc phải làm ngay, mỗi đơn đếm một loại */ todo: z.number() });
/** Danh sách của một cửa hàng; đang mở thì cũ trước, còn lại mới trước, tối đa 300. */
export async function listOnline(tx: Tx, t: string, branch: string, filter: (typeof FILTERS)[number], q: string) {
  const like = `%${q.replace(/[\\%_]/g, '\\$&')}%`, unseen = sql`EXISTS (SELECT 1 FROM kiot_online_event e WHERE ${NEW_FEEDBACK})`;
  const pick = filter === 'any' ? sql`TRUE` : filter === 'open' ? sql`o.status IN ('new', 'confirmed', 'shipping')` : filter === 'attention' ? sql`((${OPEN_REQ}) > 0 OR (${OPEN_COMPLAINT}) > 0)` : filter === 'feedback' ? unseen : sql`o.status = ${filter}`;
  const mine = sql`o.tenant_id = ${t}::bigint AND o.chi_nhanh = ${branch} AND NOT o.waiting`;
  const { rows } = await sql<Row>`${SELECT} WHERE ${mine} AND ${pick} AND (${q} = '' OR o.code ILIKE ${like} OR o.phone ILIKE ${like} OR o.customer_name ILIKE ${like} OR o.external_ref ILIKE ${like}
      OR EXISTS (SELECT 1 FROM jsonb_array_elements(o.lines) l WHERE l->>'sku' ILIKE ${like} OR l->>'name' ILIKE ${like})) ORDER BY ${filter === 'open' || filter === 'new' ? sql`o.id` : sql`o.id DESC`} LIMIT 300`.execute(tx);
  const c = (await sql<z.infer<typeof countsOut>>`SELECT count(*) FILTER (WHERE status = 'new')::int AS new, count(*) FILTER (WHERE status = 'confirmed')::int AS confirmed, count(*) FILTER (WHERE status = 'shipping')::int AS shipping,
      coalesce(sum(req), 0)::int AS requests, coalesce(sum(comp), 0)::int AS complaints, count(*) FILTER (WHERE fb)::int AS feedback,
      (count(*) FILTER (WHERE status = 'new') + coalesce(sum(req), 0) + coalesce(sum(comp), 0) + count(*) FILTER (WHERE fb AND status <> 'new' AND req = 0 AND comp = 0))::int AS todo
    FROM (SELECT o.status, (${OPEN_REQ}) AS req, (${OPEN_COMPLAINT}) AS comp, ${unseen} AS fb FROM kiot_online_order o WHERE ${mine}) x`.execute(tx)).rows[0]!;
  return { rows: rows.map(view), counts: c };
}
// [2026-12-28 07:00 PM Johnny Chu - Chu Hoàng Anh] L2-ONLINE-CON-DO
/** Số đơn còn việc phải làm (chưa xong, hoặc còn yêu cầu, khiếu nại) ở các chi nhánh người xem đứng được; `waiting`: người chia đơn thì tính cả đơn chờ chia. */
export const onlineLeft = async (tx: Tx, t: string, scope: readonly string[] | null | undefined, waiting: boolean): Promise<number> =>
  (await sql<{ n: number }>`SELECT count(*)::int AS n FROM kiot_online_order o WHERE o.tenant_id = ${t}::bigint AND (o.status IN ('new', 'confirmed', 'shipping') OR (${OPEN_REQ}) > 0 OR (${OPEN_COMPLAINT}) > 0)
    AND CASE WHEN o.waiting THEN ${waiting}::boolean ELSE ${scope ? sql`o.chi_nhanh = ANY(${[...scope]}::text[])` : sql`TRUE`} END`.execute(tx)).rows[0]!.n;
/** Đơn chờ chia, cũ trước. */
export const waitingOnline = async (tx: Tx, t: string): Promise<OrderOut[]> => (await sql<Row>`${SELECT} WHERE o.tenant_id = ${t}::bigint AND o.waiting AND o.status = 'new' ORDER BY o.id LIMIT 300`.execute(tx)).rows.map(view);

export async function detailOnline(tx: Tx, t: string, id: string): Promise<DetailOut> {
  const o = await readOnline(tx, t, id), at = (d: Date) => d.toISOString();
  const files = new Map((await documents.attachments(tx as never, t, refOf(id))).map((f) => [String(f.id), { id: String(f.id), name: f.fileName, content_type: f.contentType }]));
  const messages = (await sql<{ id: string; at: Date; sender: string; text: string; f: string | null }>`SELECT message_ref AS id, sent_at AS at, sender, text, attachment_id::text AS f FROM kiot_online_message WHERE tenant_id = ${t}::bigint AND online_id = ${id}::bigint ORDER BY sent_at, kiot_online_message.id`.execute(tx)).rows;
  const events = (await sql<{ id: string; kind: string; side: string; data: Record<string, unknown>; actor_name: string; at: Date }>`SELECT id::text, kind, side, data, actor_name, created_at AS at FROM kiot_online_event WHERE tenant_id = ${t}::bigint AND online_id = ${id}::bigint ORDER BY kiot_online_event.id`.execute(tx)).rows;
  const complaints = (await sql<{ id: string; kind: string; content: string; f: string[]; status: string; result: string; at: Date }>`SELECT id::text, kind, content, attachment_ids::text[] AS f, status, result, created_at AS at FROM kiot_online_complaint WHERE tenant_id = ${t}::bigint AND online_id = ${id}::bigint ORDER BY kiot_online_complaint.id`.execute(tx)).rows;
  const requests = (await sql<{ id: string; kind: string; payload: Record<string, unknown>; status: string; note: string; at: Date }>`SELECT id::text, kind, payload, status, note, created_at AS at FROM kiot_online_request WHERE tenant_id = ${t}::bigint AND online_id = ${id}::bigint ORDER BY kiot_online_request.id`.execute(tx)).rows;
  return { ...o, messages: messages.map(({ f, ...m }) => ({ ...m, at: at(m.at), file: (f && files.get(f)) || null })), events: events.map((e) => ({ ...e, at: at(e.at) })),
    complaints: complaints.map(({ f, at: d, ...c }) => ({ ...c, files: f.flatMap((x) => files.get(x) ?? []), created_at: at(d) })), requests: requests.map(({ at: d, ...r }) => ({ ...r, created_at: at(d) })) };
}
export const refOf = (id: string) => `kiot.online-order:${id}`;
