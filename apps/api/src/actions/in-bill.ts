// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-28 01:20 AM Johnny Chu - Chu Hoàng Anh] L2-DON-VIEC — kiot.sale.printed: ghi một lần in bill của đơn (OpenPOS tgs_pos_mark_order_printed). Chỉ là dấu cho quầy, không đổi đơn, không phát sự kiện, khoá sổ vẫn ghi được.
import { sql } from 'kysely';
import { z } from 'zod';
import { defineAction } from '@bizcity/platform/core/actions';
import { Errors } from '@bizcity/platform/core/errors';
import { SALE_DOC_TYPE } from '@open-kiot/module-ban-hang';
import { saleBranch } from '../ban-hang/doc.js';
import { assertCounterStaff, type Tx } from '../ban-hang/nap.js';

export const salePrintedAction = defineAction({
  id: 'kiot.sale.printed', title: 'Đánh dấu đã in bill của đơn',
  permission: 'kiot:ban-hang-xem', effect: 'write', idempotency: 'required', sideEffects: ['documents'],
  input: z.object({ sale_id: z.string().regex(/^kiot\.sale:[0-9A-HJKMNP-TV-Z]{26}$/) }),
  output: z.object({ sale_id: z.string(), print_count: z.number() }),
  expose: { http: { method: 'POST', path: '/api/v1/kiot/ban-hang/:sale_id/da-in' }, mcp: false, ai: 'deny' },
  branchOf: (ctx, i) => saleBranch(ctx.data.tx as unknown as Tx, ctx.tenant.id, i.sale_id),
  evidence: { objectType: SALE_DOC_TYPE, objectId: (i) => i.sale_id },
  async handler(ctx, i) {
    const tx = ctx.data.tx as unknown as Tx, t = ctx.tenant.id;
    const s = (await sql<{ id: string; quay: string }>`SELECT s.id::text, q.code AS quay FROM kiot_sale s JOIN kiot_quay q ON q.id = s.quay_id AND q.tenant_id = s.tenant_id
      WHERE s.tenant_id = ${t}::bigint AND s.doc_ref = ${i.sale_id}`.execute(tx)).rows[0];
    if (!s) throw Errors.notFound(`đơn bán ${i.sale_id}`);
    await assertCounterStaff(tx, t, s.quay, ctx.actor.id);
    await sql`INSERT INTO kiot_sale_in_bill (tenant_id, sale_id, created_by, created_by_name) VALUES (${t}::bigint, ${s.id}::bigint, ${ctx.actor.id}, ${ctx.actor.name.slice(0, 200)})`.execute(tx);
    const n = (await sql<{ n: number }>`SELECT count(*)::int AS n FROM kiot_sale_in_bill WHERE tenant_id = ${t}::bigint AND sale_id = ${s.id}::bigint`.execute(tx)).rows[0]!.n;
    return { sale_id: i.sale_id, print_count: n };
  },
});
