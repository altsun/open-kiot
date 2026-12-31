// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-28 11:05 PM Johnny Chu - Chu Hoàng Anh] P-OFF-MAY-CHU — biên bản ca đã chốt kèm phần đơn gửi bù về sau khi chốt. Biên bản không đổi; quản lý lấy phần này đối chiếu với số đơn chưa gửi thu ngân đã khai.
// [2026-12-31 07:10 PM Johnny Chu - Chu Hoàng Anh] P-OFF-DUYET — MM-3: đơn lập sau khi chốt ca, trước khi mở ca mới không thuộc ca nào nên báo ở `after_close` của ca vừa chốt, kể cả khi cửa hàng không bắt buộc mở ca.
// [2026-12-31 10:28 PM Johnny Chu - Chu Hoàng Anh] P-OFF-DUYET-MAN — thêm danh sách ca đã chốt: trước đó không có chỗ nào cho biết mã ca để mở lại biên bản.
import { sql, type RawBuilder } from 'kysely';
import { z } from 'zod';
import { defineAction } from '@bizcity/platform/core/actions';
import { Errors } from '@bizcity/platform/core/errors';
import { caBranch, caSelect, reportOut } from '../actions/ca.js';
import { money } from '../ban-hang/doc.js';
import type { Tx } from '../ban-hang/nap.js';
import { mine } from './duyet.js';
import { offlinePending } from './ly-do.js';

const sumOut = z.object({ count: z.number(), total: z.string(), by_payment: z.array(z.object({ method: z.string(), amount: z.string() })) });
/** Số đơn, tổng, tiền theo hình thức của các đơn gửi bù khớp điều kiện; gồm cả đơn đang chờ duyệt vì tiền đã thu. */
async function sumOf(tx: Tx, t: string, where: RawBuilder<unknown>): Promise<z.infer<typeof sumOut>> {
  const from = sql`kiot_don_mat_mang d JOIN kiot_sale s ON s.tenant_id = d.tenant_id AND s.id = d.sale_id`, only = sql`d.tenant_id = ${t}::bigint AND s.sale_status <> 'voided' AND ${where}`;
  const n = (await sql<{ count: number; total: string }>`SELECT count(*)::int AS count, coalesce(sum(s.total), 0)::text AS total FROM ${from} WHERE ${only}`.execute(tx)).rows[0]!;
  const by = (await sql<{ method: string; amount: string }>`SELECT p.method_code AS method, sum(p.amount)::text AS amount FROM ${from} JOIN kiot_sale_payment_hl p ON p.tenant_id = s.tenant_id AND p.sale_id = s.id WHERE ${only} GROUP BY 1 ORDER BY sum(p.amount) DESC, 1`.execute(tx)).rows;
  return { count: n.count, total: money(n.total), by_payment: by.map((p) => ({ method: p.method, amount: money(p.amount) })) };
}
/** Đơn lập sau khi ca này chốt, trước khi quầy mở ca kế tiếp: không thuộc ca nào. */
const afterClose = (quayId: string, closedAt: Date) => sql`s.quay_id = ${quayId}::bigint AND s.created_at > ${closedAt}
  AND NOT EXISTS (SELECT 1 FROM kiot_ca c WHERE c.tenant_id = s.tenant_id AND c.quay_id = s.quay_id AND c.opened_at > ${closedAt} AND c.opened_at <= s.created_at)`;

export const caGetAction = defineAction({
  id: 'kiot.ca.get', title: 'Xem biên bản ca đã chốt', permission: 'kiot:ban-hang-xem', effect: 'read', idempotency: 'natural',
  input: z.object({ ca_id: z.string().regex(/^[0-9]{1,18}$/) }), output: reportOut.extend({ late_offline: sumOut, after_close: sumOut }),
  expose: { http: { method: 'GET', path: '/api/v1/kiot/ca/xem' }, mcp: false, ai: 'read' },
  branchOf: (ctx, i) => caBranch(ctx.data.tx as unknown as Tx, ctx.tenant.id, i.ca_id),
  async handler(ctx, i) {
    const tx = ctx.data.tx as unknown as Tx, t = ctx.tenant.id, c = (await caSelect(tx, t, sql`c.id = ${i.ca_id}::bigint`)).rows[0];
    if (!c) throw Errors.notFound(`ca ${i.ca_id}`);
    if (c.status !== 'closed') throw Errors.conflict('Ca chưa chốt nên chưa có biên bản', { code: 'SHIFT_NOT_CLOSED', ca_id: c.id });
    return { ...(c.report as z.infer<typeof reportOut>), late_offline: await sumOf(tx, t, sql`d.late_ca_id = ${c.id}::bigint`), after_close: await sumOf(tx, t, afterClose(c.quay_id, c.closed_at!)) };
  },
});

const countOut = z.object({ count: z.number(), total: z.string() });
const closedOut = z.object({ ca_id: z.string(), quay: z.string(), branch: z.string(), opened_at: z.string(), closed_at: z.string(), closed_by_name: z.string(), difference: z.string(), /** Thu ngân khai lúc chốt: đơn còn trên máy. */ offline_pending: offlinePending.nullable(), late_offline: countOut, after_close: countOut });
interface ClosedRow { ca_id: string; quay: string; branch: string; opened_at: Date; closed_at: Date; report: z.infer<typeof reportOut>; late: number; late_total: string; after: number; after_total: string }
export const caClosedAction = defineAction({
  id: 'kiot.ca.closed', title: 'Danh sách ca đã chốt', permission: 'kiot:ban-hang-xem', effect: 'read', idempotency: 'natural',
  input: z.object({ quay: z.string().regex(/^[A-Z0-9_.-]{1,20}$/).optional(), /** Chỉ ca có đơn về sau khi chốt, hoặc đơn lập khi quầy chưa mở ca mới. */ late: z.enum(['true', 'false']).default('false'), limit: z.coerce.number().int().min(1).max(100).default(20), cursor: z.string().regex(/^[0-9]{1,18}$/).optional() }),
  output: z.object({ items: z.array(closedOut), next_cursor: z.string().nullable() }),
  expose: { http: { method: 'GET', path: '/api/v1/kiot/ca/da-chot' }, mcp: false, ai: 'read' },
  async handler(ctx, i) {
    const tx = ctx.data.tx as unknown as Tx, t = ctx.tenant.id;
    const sums = (where: RawBuilder<unknown>) => sql`(SELECT count(*)::int AS n, coalesce(sum(s.total), 0)::text AS total FROM kiot_don_mat_mang d JOIN kiot_sale s ON s.tenant_id = d.tenant_id AND s.id = d.sale_id WHERE d.tenant_id = c.tenant_id AND s.sale_status <> 'voided' AND ${where})`;
    const rows = (await sql<ClosedRow>`SELECT c.id::text AS ca_id, q.code AS quay, q.chi_nhanh AS branch, c.opened_at, c.closed_at, c.report, l.n AS late, l.total AS late_total, a.n AS after, a.total AS after_total
        FROM kiot_ca c JOIN kiot_quay q ON q.id = c.quay_id AND q.tenant_id = c.tenant_id
        CROSS JOIN LATERAL (SELECT min(n.opened_at) AS at FROM kiot_ca n WHERE n.tenant_id = c.tenant_id AND n.quay_id = c.quay_id AND n.opened_at > c.closed_at) nx
        CROSS JOIN LATERAL ${sums(sql`d.late_ca_id = c.id`)} l CROSS JOIN LATERAL ${sums(sql`s.quay_id = c.quay_id AND s.created_at > c.closed_at AND (nx.at IS NULL OR s.created_at < nx.at)`)} a
       WHERE c.tenant_id = ${t}::bigint AND c.status = 'closed' AND ${mine(ctx)} AND (${i.quay ?? null}::text IS NULL OR q.code = ${i.quay ?? null}) AND (${i.late !== 'true'} OR l.n + a.n > 0)
         AND (${i.cursor ?? null}::bigint IS NULL OR c.id < ${i.cursor ?? null}::bigint) ORDER BY c.id DESC LIMIT ${i.limit + 1}`.execute(tx)).rows;
    const page = rows.slice(0, i.limit);
    return { next_cursor: rows.length > i.limit ? page[page.length - 1]!.ca_id : null, items: page.map((r) => ({ ca_id: r.ca_id, quay: r.quay, branch: r.branch, opened_at: r.opened_at.toISOString(), closed_at: r.closed_at.toISOString(), closed_by_name: r.report.closed_by_name ?? '', difference: r.report.difference,
      offline_pending: r.report.offline_pending ?? null, late_offline: { count: r.late, total: money(r.late_total) }, after_close: { count: r.after, total: money(r.after_total) } })) };
  },
});
