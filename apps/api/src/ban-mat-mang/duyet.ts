// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-28 11:05 PM Johnny Chu - Chu Hoàng Anh] P-OFF-MAY-CHU — danh sách đơn gửi bù và lệnh duyệt. Duyệt = quản lý đã xem và nhận số đã thu; lúc đó Kế toán mới nhận đơn, đúng một lần. Không có từ chối vì khách đã cầm hàng (NT-BH-077 S2).
// [2026-12-31 07:10 PM Johnny Chu - Chu Hoàng Anh] P-OFF-DUYET — chủ dự án quyết 30/12/2026: người bán không tự duyệt đơn của mình, dù có quyền duyệt; cửa hàng trưởng khác hoặc kế toán duyệt.
import { sql, type RawBuilder } from 'kysely';
import { z } from 'zod';
import { defineAction, type ActionContext } from '@bizcity/platform/core/actions';
import { AppError, Errors } from '@bizcity/platform/core/errors';
import { SALE_DOC_TYPE } from '@open-kiot/module-ban-hang';
import { emitConfirmed } from '../ban-hang/ghi-don.js';
import { money, saleBranch } from '../ban-hang/doc.js';
import type { Tx } from '../ban-hang/nap.js';
import { noLike, printedNoOf } from '../ban-hang/so-phieu.js';
import { atMine } from '../hoa-don/doc.js';
import { BASE } from './cong-tac.js';
import { reasonOut } from './ly-do.js';

export const PERM_APPROVE = 'kiot:mat-mang-duyet', SELF_CODE = 'OFFLINE_SELF_APPROVE';
const DAY = z.string().regex(/^\d{4}-\d{2}-\d{2}$/), SALE = z.string().regex(/^kiot\.sale:[0-9A-HJKMNP-TV-Z]{26}$/);
const itemOut = z.object({ sale_id: z.string(), sale_no: z.string(), printed_no: z.string(), quay: z.string(), branch: z.string(), business_date: z.string(), created_at: z.string(), received_at: z.string(), cashier_name: z.string(), sent_by_name: z.string(), seller_unverified: z.boolean(),
  total: z.string(), /** Số máy chủ tính lại; trống khi không tính được. */ recomputed_total: z.string().nullable(), reasons: z.array(reasonOut), review_status: z.enum(['', 'pending', 'approved']), decided_by_name: z.string(), decided_at: z.string().nullable(), note: z.string(), /** Người gọi duyệt được đơn này ngay lúc này. */ can_approve: z.boolean() });
type Item = z.infer<typeof itemOut>;
type Row = Omit<Item, 'created_at' | 'received_at' | 'decided_at' | 'can_approve'> & { id: string; seller: string; waiting: boolean; created_at: Date; received_at: Date; decided_at: Date | null };
const FROM = sql`kiot_don_mat_mang d JOIN kiot_sale s ON s.tenant_id = d.tenant_id AND s.id = d.sale_id JOIN kiot_quay q ON q.id = s.quay_id AND q.tenant_id = s.tenant_id`;
const rowsOf = async (tx: Tx, t: string, where: RawBuilder<unknown>, limit: number) => (await sql<Row>`SELECT s.id::text, d.review_status = 'pending' AS waiting, s.doc_ref AS sale_id, s.sale_no, ${printedNoOf('s')} AS printed_no, q.code AS quay, q.chi_nhanh AS branch, to_char(s.business_date, 'YYYY-MM-DD') AS business_date,
      d.created_at, d.received_at, s.created_by AS seller, s.created_by_name AS cashier_name, d.sent_by_name, d.seller_unverified, s.total::text, d.recomputed_total::text, d.reasons, d.review_status, d.decided_by_name, d.decided_at, d.note
    FROM ${FROM} WHERE d.tenant_id = ${t}::bigint AND ${where} ORDER BY waiting DESC, s.id DESC LIMIT ${limit}`.execute(tx)).rows;
const view = (ctx: ActionContext, { id: _id, waiting, seller, ...r }: Row): Item => ({ ...r, can_approve: waiting && seller !== ctx.actor.id && ctx.can(PERM_APPROVE), total: money(r.total), recomputed_total: r.recomputed_total === null ? null : money(r.recomputed_total),
  created_at: r.created_at.toISOString(), received_at: r.received_at.toISOString(), decided_at: r.decided_at?.toISOString() ?? null });
/** Người duyệt thấy mọi quầy trong phạm vi chi nhánh; người khác chỉ thấy quầy mình được đứng. */
export const mine = (ctx: ActionContext) => ctx.can(PERM_APPROVE) ? sql`(${ctx.branchScope === null} OR q.chi_nhanh = '' OR q.chi_nhanh = ANY(${[...(ctx.branchScope ?? [])]}::text[]))` : atMine(ctx);

export const offlineListAction = defineAction({
  id: 'kiot.offline.list', title: 'Danh sách đơn bán lúc mất mạng', permission: 'kiot:ban-hang-xem', effect: 'read', idempotency: 'natural',
  input: z.object({ status: z.enum(['pending', 'approved', 'all']).default('pending'), /** Đơn lập sau khi tải lại trang, chưa kiểm được người bán. */ unverified: z.enum(['true', 'false']).optional(), from: DAY.optional(), to: DAY.optional(),
    branch: z.string().max(20).optional(), q: z.string().trim().max(100).default(''), limit: z.coerce.number().int().min(1).max(200).default(50), cursor: z.string().regex(/^[01]\.\d{1,18}$/).optional() }),
  output: z.object({ items: z.array(itemOut), next_cursor: z.string().nullable(), /** Số đơn đang chờ duyệt mà người gọi thấy được, không theo bộ lọc. */ pending: z.number() }),
  expose: { http: { method: 'GET', path: `${BASE}/don` }, mcp: false, ai: 'read' },
  branchOf: async (_ctx, i) => i.branch || null,
  async handler(ctx, i) {
    if (i.from && i.to && i.from > i.to) throw Errors.validation('Ngày bắt đầu sau ngày kết thúc', { code: 'RANGE_INVALID' });
    const tx = ctx.data.tx as unknown as Tx, t = ctx.tenant.id, p = `%${i.q.replace(/[\\%_]/g, '\\$&')}%`, [w, last] = i.cursor?.split('.') ?? [];
    const rows = await rowsOf(tx, t, sql`${mine(ctx)} AND (${i.status} = 'all' OR d.review_status = ${i.status}) AND (${i.unverified ?? null}::text IS NULL OR d.seller_unverified = ${i.unverified === 'true'})
      AND (${i.from ?? null}::date IS NULL OR s.business_date >= ${i.from ?? null}::date) AND (${i.to ?? null}::date IS NULL OR s.business_date <= ${i.to ?? null}::date) AND (${i.branch ?? null}::text IS NULL OR q.chi_nhanh = ${i.branch ?? null})
      AND (${i.q} = '' OR ${noLike('s', p)} OR s.partner_name ILIKE ${p} OR s.partner_phone ILIKE ${p} OR s.created_by_name ILIKE ${p})
      AND (${last ?? null}::bigint IS NULL OR (d.review_status = 'pending', s.id) < (${w === '1'}, ${last ?? null}::bigint))`, i.limit + 1);
    const page = rows.slice(0, i.limit), end = page[page.length - 1];
    const pending = (await sql<{ n: number }>`SELECT count(*)::int AS n FROM ${FROM} WHERE d.tenant_id = ${t}::bigint AND d.review_status = 'pending' AND ${mine(ctx)}`.execute(tx)).rows[0]!.n;
    return { items: page.map((r) => view(ctx, r)), next_cursor: rows.length > i.limit && end ? `${end.waiting ? 1 : 0}.${end.id}` : null, pending };
  },
});

export const offlineApproveAction = defineAction({
  id: 'kiot.offline.approve', title: 'Duyệt đơn bán lúc mất mạng', permission: PERM_APPROVE, effect: 'write', idempotency: 'natural', sideEffects: ['documents'],
  input: z.object({ sale_id: SALE, note: z.string().trim().max(500).default('') }), output: itemOut,
  expose: { http: { method: 'POST', path: `${BASE}/don/duyet` }, mcp: false, ai: 'deny' },
  branchOf: (ctx, i) => saleBranch(ctx.data.tx as unknown as Tx, ctx.tenant.id, i.sale_id),
  evidence: { objectType: SALE_DOC_TYPE, objectId: (i) => i.sale_id },
  async handler(ctx, i) {
    const tx = ctx.data.tx as unknown as Tx, t = ctx.tenant.id;
    // khoá đơn trước: hai người cùng duyệt thì người sau thấy kết quả người trước, không phát sự kiện lần hai
    const s = (await sql<{ id: string; seller: string }>`SELECT id::text, created_by AS seller FROM kiot_sale WHERE tenant_id = ${t}::bigint AND doc_ref = ${i.sale_id} FOR UPDATE`.execute(tx)).rows[0];
    const d = s && (await sql<{ review_status: string; event: Parameters<typeof emitConfirmed>[1] }>`SELECT review_status, event FROM kiot_don_mat_mang WHERE tenant_id = ${t}::bigint AND sale_id = ${s.id}::bigint`.execute(tx)).rows[0];
    if (!d) throw Errors.notFound(`đơn lập lúc mất mạng ${i.sale_id}`);
    if (d.review_status === '') throw Errors.conflict('Đơn này khớp, không cần duyệt', { code: 'OFFLINE_NOT_PENDING' });
    if (s.seller === ctx.actor.id) throw new AppError('FORBIDDEN', 'Người bán không tự duyệt đơn của mình: nhờ cửa hàng trưởng khác hoặc kế toán duyệt', 403, { code: SELF_CODE });
    if (d.review_status === 'pending') {
      await sql`UPDATE kiot_don_mat_mang SET review_status = 'approved', decided_by = ${ctx.actor.id}, decided_by_name = ${ctx.actor.name.slice(0, 200)}, decided_at = now(), note = ${i.note} WHERE tenant_id = ${t}::bigint AND sale_id = ${s.id}::bigint`.execute(tx);
      await emitConfirmed(ctx, d.event);
    }
    return view(ctx, (await rowsOf(tx, t, sql`s.id = ${s.id}::bigint`, 1))[0]!);
  },
});
