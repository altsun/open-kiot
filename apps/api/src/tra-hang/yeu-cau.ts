// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-28 12:10 AM Johnny Chu - Chu Hoàng Anh] L2-TRA-DUYET — yêu cầu trả quá hạn hoặc trả đơn của cửa hàng khác: đọc, mở, ghi quyết định, đánh dấu đã dùng. Người gửi không tự quyết; phiếu trả phải khớp từng dòng, số lượng, tình trạng.
//   Port open-ketoan@e387cf7f4:modules/pos/api/return-approval.ts (submitApproval, decideApproval, verifyApprovalForReturn).
import { z } from 'zod';
import { sql } from 'kysely';
import type { ActionContext } from '@bizcity/platform/core/actions';
import { Errors } from '@bizcity/platform/core/errors';
import { sameReturnLines, type ConditionLine, type ReturnCondition } from '@open-kiot/retail-kernel';
import { money, qty } from '../ban-hang/doc.js';
import type { Tx } from '../ban-hang/nap.js';

export const STATUS = ['pending', 'approved', 'rejected', 'used'] as const;
export type RequestStatus = (typeof STATUS)[number];
const WORD: Record<RequestStatus, string> = { pending: 'chờ duyệt', approved: 'đã duyệt', rejected: 'bị từ chối', used: 'đã lập phiếu trả' };
export const CONDITION = z.enum(['good', 'bad']);
export const requestOut = z.object({ request_id: z.string(), sale_no: z.string(), sale_branch: z.string(), sale_date: z.string(), partner_name: z.string(), partner_phone: z.string(),
  /** Chi nhánh nhận trả. */ branch: z.string(), cross_shop: z.boolean(), late: z.boolean(), deadline: z.string(), status: z.enum(STATUS), refund_total: z.string(), reason: z.string(), note: z.string(),
  requested_by: z.string(), requested_by_name: z.string(), requested_at: z.string(), decided_by_name: z.string(), decided_at: z.string().nullable(), decision_note: z.string(), return_no: z.string(),
  lines: z.array(z.object({ line_key: z.string(), sku: z.string(), name: z.string(), unit: z.string(), qty: z.string(), condition: CONDITION, refund: z.string() })),
  log: z.array(z.object({ step: z.enum(['submit', 'approve', 'reject', 'use']), by: z.string(), note: z.string(), at: z.string() })) });
export type RequestView = z.infer<typeof requestOut>;
export interface RequestLine { line_key: string; qty: string; condition: ReturnCondition; refund: string }
type Row = Omit<RequestView, 'request_id' | 'requested_at' | 'decided_at' | 'log'> & { id: string; requested_at: Date; decided_at: Date | null; log: RequestView['log'] };

/** Đọc yêu cầu theo điều kiện, mới nhất trước. Tên hàng lấy từ dòng đơn gốc. */
export async function readRequests(tx: Tx, t: string, where: ReturnType<typeof sql>, limit = 500): Promise<RequestView[]> {
  const { rows } = await sql<Row>`SELECT y.id::text, s.sale_no, q.chi_nhanh AS sale_branch, to_char(s.business_date, 'YYYY-MM-DD') AS sale_date, s.partner_name, s.partner_phone, y.chi_nhanh AS branch, y.cross_shop, y.late,
      to_char(y.deadline, 'YYYY-MM-DD') AS deadline, y.status, y.refund_total::text, y.reason, y.note, y.requested_by, y.requested_by_name, y.requested_at, y.decided_by_name, y.decided_at, y.decision_note, coalesce(r.return_no, '') AS return_no,
      (SELECT jsonb_agg(x.v || jsonb_build_object('sku', l.sku, 'name', l.name, 'unit', l.unit) ORDER BY x.n) FROM jsonb_array_elements(y.lines) WITH ORDINALITY x(v, n)
         JOIN kiot_sale_line l ON l.tenant_id = y.tenant_id AND l.sale_id = y.sale_id AND l.line_key = x.v->>'line_key') AS lines,
      (SELECT jsonb_agg(jsonb_build_object('step', g.step, 'by', g.actor_name, 'note', g.note, 'at', to_char(g.at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')) ORDER BY g.id)
         FROM kiot_yeu_cau_tra_nhat_ky g WHERE g.tenant_id = y.tenant_id AND g.request_id = y.id) AS log
    FROM kiot_yeu_cau_tra y JOIN kiot_sale s ON s.tenant_id = y.tenant_id AND s.id = y.sale_id JOIN kiot_quay q ON q.tenant_id = s.tenant_id AND q.id = s.quay_id
      LEFT JOIN kiot_return r ON r.tenant_id = y.tenant_id AND r.id = y.return_id
   WHERE y.tenant_id = ${t}::bigint AND ${where} ORDER BY y.id DESC LIMIT ${limit}`.execute(tx);
  return rows.map(({ id, requested_at, decided_at, refund_total, lines, ...r }) => ({ request_id: id, ...r, refund_total: money(refund_total), requested_at: requested_at.toISOString(), decided_at: decided_at?.toISOString() ?? null,
    lines: lines.map((l) => ({ ...l, qty: qty(l.qty), refund: money(l.refund) })) }));
}
export async function readRequest(tx: Tx, t: string, id: string): Promise<RequestView> {
  const r = (await readRequests(tx, t, sql`y.id = ${id}::bigint`, 1))[0];
  if (!r) throw Errors.notFound(`yêu cầu trả hàng ${id}`);
  return r;
}

type Who = Pick<ActionContext, 'actor' | 'tenant'>;
async function log(tx: Tx, ctx: Who, id: string, step: 'submit' | 'approve' | 'reject' | 'use', note: string): Promise<void> {
  await sql`INSERT INTO kiot_yeu_cau_tra_nhat_ky (tenant_id, request_id, step, note, actor, actor_name)
    VALUES (${ctx.tenant.id}::bigint, ${id}::bigint, ${step}, ${note}, ${ctx.actor.id}, ${ctx.actor.name.slice(0, 200)})`.execute(tx);
}

export interface NewRequest { saleId: string; saleNo: string; branch: string; crossShop: boolean; late: boolean; lines: readonly RequestLine[]; refund: string; deadline: string; reason: string; note: string }
/** Mở yêu cầu. Đang giữ khoá đơn gốc nên hai máy cùng gửi thì máy sau thấy yêu cầu còn mở. */
export async function openRequest(tx: Tx, ctx: Who, r: NewRequest): Promise<string> {
  const t = ctx.tenant.id;
  const open = (await sql<{ id: string; status: RequestStatus }>`SELECT id::text, status FROM kiot_yeu_cau_tra WHERE tenant_id = ${t}::bigint AND sale_id = ${r.saleId}::bigint AND chi_nhanh = ${r.branch} AND status IN ('pending', 'approved')`.execute(tx)).rows[0];
  if (open) throw Errors.conflict(`Đơn ${r.saleNo} đã có yêu cầu trả hàng ${WORD[open.status]}`, { code: 'RETURN_REQUEST_OPEN', status: open.status, request_id: open.id });
  const id = (await sql<{ id: string }>`INSERT INTO kiot_yeu_cau_tra (tenant_id, sale_id, chi_nhanh, cross_shop, late, lines, refund_total, deadline, reason, note, requested_by, requested_by_name)
    VALUES (${t}::bigint, ${r.saleId}::bigint, ${r.branch}, ${r.crossShop}, ${r.late}, ${JSON.stringify(r.lines)}::jsonb, ${r.refund}::numeric, ${r.deadline}::date, ${r.reason.trim()}, ${r.note.trim()}, ${ctx.actor.id}, ${ctx.actor.name.slice(0, 200)})
    RETURNING id::text`.execute(tx)).rows[0]!.id;
  await log(tx, ctx, id, 'submit', r.reason.trim());
  return id;
}

interface Held { id: string; status: RequestStatus; sale_id: string; chi_nhanh: string; cross_shop: boolean; lines: RequestLine[]; requested_by: string; decided_by: string | null; decision_note: string }
const hold = async (tx: Tx, t: string, id: string): Promise<Held> => {
  const r = (await sql<Held>`SELECT id::text, status, sale_id::text, chi_nhanh, cross_shop, lines, requested_by, decided_by, decision_note FROM kiot_yeu_cau_tra WHERE tenant_id = ${t}::bigint AND id = ${id}::bigint FOR UPDATE`.execute(tx)).rows[0];
  if (!r) throw Errors.notFound(`yêu cầu trả hàng ${id}`);
  return r;
};

export async function decideRequest(tx: Tx, ctx: Who, id: string, approve: boolean, note: string): Promise<void> {
  const r = await hold(tx, ctx.tenant.id, id);
  if (r.requested_by === ctx.actor.id) throw Errors.forbidden(`Người gửi yêu cầu không tự ${approve ? 'duyệt' : 'từ chối'}: nhờ người khác có quyền duyệt trả hàng`);
  if (r.status !== 'pending') throw Errors.conflict(`Yêu cầu trả hàng này ${WORD[r.status]}, không quyết định lại`, { code: 'RETURN_REQUEST_STATE', status: r.status });
  if (!approve && note.length < 3) throw Errors.validation('Từ chối thì phải ghi lý do', { code: 'RETURN_REQUEST_REASON', field: 'note' });
  await sql`UPDATE kiot_yeu_cau_tra SET status = ${approve ? 'approved' : 'rejected'}, decided_by = ${ctx.actor.id}, decided_by_name = ${ctx.actor.name.slice(0, 200)}, decided_at = now(), decision_note = ${note}
    WHERE tenant_id = ${ctx.tenant.id}::bigint AND id = ${id}::bigint`.execute(tx);
  await log(tx, ctx, id, approve ? 'approve' : 'reject', note);
}

/** Yêu cầu dùng để lập phiếu trả này: đã duyệt, đúng đơn, đúng chi nhánh, khớp nội dung. Khoá lại tới hết giao dịch. */
export async function requestForReturn(tx: Tx, t: string, id: string, x: { saleId: string; branch: string; lines: readonly ConditionLine[] }): Promise<{ id: string; crossShop: boolean; approvedBy: string; note: string }> {
  const r = await hold(tx, t, id);
  if (r.sale_id !== x.saleId || r.chi_nhanh !== x.branch) throw Errors.validation('Yêu cầu duyệt này của đơn khác hoặc cửa hàng khác', { code: 'RETURN_REQUEST_MISMATCH', field: 'sale' });
  if (r.status !== 'approved') throw Errors.conflict(`Yêu cầu trả hàng này ${WORD[r.status]}, chưa lập phiếu trả theo nó được`, { code: 'RETURN_REQUEST_STATE', status: r.status });
  if (!sameReturnLines(r.lines.map((l) => ({ lineKey: l.line_key, qty: l.qty, condition: l.condition })), x.lines)) {
    throw Errors.validation('Hàng trả khác nội dung đã duyệt (dòng, số lượng hoặc tình trạng): lập đúng như yêu cầu, hoặc gửi yêu cầu mới', { code: 'RETURN_REQUEST_MISMATCH', field: 'lines' });
  }
  return { id: r.id, crossShop: r.cross_shop, approvedBy: r.decided_by!, note: r.decision_note.length >= 3 ? r.decision_note : `Theo yêu cầu duyệt số ${r.id}` };
}

export async function markUsed(tx: Tx, ctx: Who, id: string, returnId: string, returnNo: string): Promise<void> {
  await sql`UPDATE kiot_yeu_cau_tra SET status = 'used', return_id = ${returnId}::bigint WHERE tenant_id = ${ctx.tenant.id}::bigint AND id = ${id}::bigint`.execute(tx);
  await log(tx, ctx, id, 'use', returnNo);
}
