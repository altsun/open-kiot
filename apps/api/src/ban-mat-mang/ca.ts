// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-28 11:05 PM Johnny Chu - Chu Hoàng Anh] P-OFF-MAY-CHU — biên bản ca đã chốt kèm phần đơn gửi bù về sau khi chốt. Biên bản không đổi; quản lý lấy phần này đối chiếu với số đơn chưa gửi thu ngân đã khai.
import { sql } from 'kysely';
import { z } from 'zod';
import { defineAction } from '@bizcity/platform/core/actions';
import { Errors } from '@bizcity/platform/core/errors';
import { caBranch, caSelect, reportOut } from '../actions/ca.js';
import { money } from '../ban-hang/doc.js';
import type { Tx } from '../ban-hang/nap.js';

/** Ca của quầy lúc lập đơn, nếu đã chốt. Giữ khoá để ca không chốt giữa chừng: hoặc ca chốt thấy đơn này, hoặc đơn này thấy ca đã chốt. */
export async function closedShiftAt(tx: Tx, t: string, quayId: string, at: Date): Promise<string | null> {
  const c = (await sql<{ id: string; status: string }>`SELECT id::text, status FROM kiot_ca WHERE tenant_id = ${t}::bigint AND quay_id = ${quayId}::bigint AND opened_at <= ${at} AND (closed_at IS NULL OR closed_at >= ${at})
    ORDER BY opened_at DESC LIMIT 1 FOR SHARE`.execute(tx)).rows[0];
  return c?.status === 'closed' ? c.id : null;
}

const lateOut = z.object({ count: z.number(), total: z.string(), by_payment: z.array(z.object({ method: z.string(), amount: z.string() })) });
async function lateOf(tx: Tx, t: string, caId: string): Promise<z.infer<typeof lateOut>> {
  const n = (await sql<{ count: number; total: string }>`SELECT count(*)::int AS count, coalesce(sum(s.total), 0)::text AS total FROM kiot_don_mat_mang d JOIN kiot_sale s ON s.tenant_id = d.tenant_id AND s.id = d.sale_id
    WHERE d.tenant_id = ${t}::bigint AND d.late_ca_id = ${caId}::bigint`.execute(tx)).rows[0]!;
  const by = (await sql<{ method: string; amount: string }>`SELECT p.method_code AS method, sum(p.amount)::text AS amount FROM kiot_don_mat_mang d JOIN kiot_sale_payment_hl p ON p.tenant_id = d.tenant_id AND p.sale_id = d.sale_id
    WHERE d.tenant_id = ${t}::bigint AND d.late_ca_id = ${caId}::bigint GROUP BY 1 ORDER BY sum(p.amount) DESC, 1`.execute(tx)).rows;
  return { count: n.count, total: money(n.total), by_payment: by.map((p) => ({ method: p.method, amount: money(p.amount) })) };
}

export const caGetAction = defineAction({
  id: 'kiot.ca.get', title: 'Xem biên bản ca đã chốt', permission: 'kiot:ban-hang-xem', effect: 'read', idempotency: 'natural',
  input: z.object({ ca_id: z.string().regex(/^[0-9]{1,18}$/) }), output: reportOut.extend({ late_offline: lateOut }),
  expose: { http: { method: 'GET', path: '/api/v1/kiot/ca/xem' }, mcp: false, ai: 'read' },
  branchOf: (ctx, i) => caBranch(ctx.data.tx as unknown as Tx, ctx.tenant.id, i.ca_id),
  async handler(ctx, i) {
    const tx = ctx.data.tx as unknown as Tx, t = ctx.tenant.id, c = (await caSelect(tx, t, sql`c.id = ${i.ca_id}::bigint`)).rows[0];
    if (!c) throw Errors.notFound(`ca ${i.ca_id}`);
    if (c.status !== 'closed') throw Errors.conflict('Ca chưa chốt nên chưa có biên bản', { code: 'SHIFT_NOT_CLOSED', ca_id: c.id });
    return { ...(c.report as z.infer<typeof reportOut>), late_offline: await lateOf(tx, t, c.id) };
  },
});
