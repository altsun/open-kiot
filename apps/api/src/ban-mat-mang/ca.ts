// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-28 11:05 PM Johnny Chu - Chu Hoàng Anh] P-OFF-MAY-CHU — biên bản ca đã chốt kèm phần đơn gửi bù về sau khi chốt. Biên bản không đổi; quản lý lấy phần này đối chiếu với số đơn chưa gửi thu ngân đã khai.
// [2026-12-31 07:10 PM Johnny Chu - Chu Hoàng Anh] P-OFF-DUYET — MM-3: đơn lập sau khi chốt ca, trước khi mở ca mới không thuộc ca nào nên báo ở `after_close` của ca vừa chốt, kể cả khi cửa hàng không bắt buộc mở ca.
import { sql, type RawBuilder } from 'kysely';
import { z } from 'zod';
import { defineAction } from '@bizcity/platform/core/actions';
import { Errors } from '@bizcity/platform/core/errors';
import { caBranch, caSelect, reportOut } from '../actions/ca.js';
import { money } from '../ban-hang/doc.js';
import type { Tx } from '../ban-hang/nap.js';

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
