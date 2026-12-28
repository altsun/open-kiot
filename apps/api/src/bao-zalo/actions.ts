// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-28 07:18 PM Johnny Chu - Chu Hoàng Anh] L2-BAO-ZALO — chọn nhóm Zalo nhận báo đơn của từng chi nhánh; để trống là tắt, như mặc định.
import { z } from 'zod';
import { sql } from 'kysely';
import { defineAction, type ActionContext } from '@bizcity/platform/core/actions';
import { Errors } from '@bizcity/platform/core/errors';
import type { Tx } from '../ban-hang/nap.js';
import { defaultZalo } from './nha-cung-cap.js';

const PATH = '/api/v1/kiot/cai-dat/bao-zalo';
const row = z.object({ branch: z.string(), group: z.string(), /** Tin gần nhất của chi nhánh. */ last: z.object({ sale_no: z.string(), state: z.enum(['queued', 'sending', 'sent', 'failed', 'unknown']), message: z.string(), at: z.string() }).nullable() });
type Row = z.infer<typeof row>;
async function rowsOf(ctx: ActionContext): Promise<Row[]> {
  const t = ctx.tenant.id;
  const { rows } = await sql<Row>`SELECT b.branch, coalesce(g.nhom, '') AS "group", (SELECT json_build_object('sale_no', s.sale_no, 'state', m.state, 'message', m.message, 'at', m.queued_at)
        FROM kiot_zalo_tin m JOIN kiot_einvoice e ON e.id = m.einvoice_id AND e.tenant_id = m.tenant_id JOIN kiot_sale s ON s.id = e.sale_id AND s.tenant_id = e.tenant_id JOIN kiot_quay q ON q.id = s.quay_id AND q.tenant_id = s.tenant_id
       WHERE m.tenant_id = ${t}::bigint AND q.chi_nhanh = b.branch ORDER BY m.queued_at DESC, m.id DESC LIMIT 1) AS last
    FROM (SELECT DISTINCT chi_nhanh AS branch FROM kiot_quay WHERE tenant_id = ${t}::bigint AND archived_at IS NULL) b
    LEFT JOIN kiot_zalo_nhom g ON g.tenant_id = ${t}::bigint AND g.chi_nhanh = b.branch ORDER BY b.branch`.execute(ctx.data.tx as unknown as Tx);
  return rows.filter((r) => ctx.branchScope === null || ctx.branchScope === undefined || ctx.branchScope.includes(r.branch));
}
/** none: chưa nối; simulated: chỉ thử, không có tin nào tới Zalo. */
const link = (t: string): 'none' | 'simulated' | 'live' => { const p = defaultZalo(t); return !p ? 'none' : p.simulated ? 'simulated' : 'live'; };

export const zaloListAction = defineAction({
  id: 'kiot.zalo-bill.list', title: 'Xem nhóm Zalo nhận báo đơn', permission: 'kiot:cau-hinh-xem', effect: 'read', idempotency: 'natural',
  input: z.object({}), output: z.object({ link: z.enum(['none', 'simulated', 'live']), items: z.array(row) }), expose: { http: { method: 'GET', path: PATH }, mcp: false, ai: 'deny' },
  handler: async (ctx) => ({ link: link(ctx.tenant.id), items: await rowsOf(ctx) }),
});

export const zaloSetAction = defineAction({
  id: 'kiot.zalo-bill.set', title: 'Đổi nhóm Zalo nhận báo đơn', permission: 'kiot:cau-hinh-sua', effect: 'write', idempotency: 'required', sideEffects: ['settings'],
  input: z.object({ branch: z.string().regex(/^[A-Z0-9_.-]{0,20}$/), group: z.string().trim().max(100).describe('Trống = tắt báo') }), output: row,
  expose: { http: { method: 'PUT', path: PATH }, mcp: false, ai: 'deny' }, branchOf: async (_ctx, i) => i.branch || null,
  evidence: { objectType: 'kiot.zalo-bill', objectId: (i) => i.branch || 'chung' },
  async handler(ctx, i) {
    const tx = ctx.data.tx as unknown as Tx, t = ctx.tenant.id, find = async () => (await rowsOf(ctx)).find((r) => r.branch === i.branch);
    if (!(await find())) throw Errors.notFound(`chi nhánh ${i.branch || '(chung)'}`);
    if (!i.group) await sql`DELETE FROM kiot_zalo_nhom WHERE tenant_id = ${t}::bigint AND chi_nhanh = ${i.branch}`.execute(tx);
    else {
      if (link(t) === 'none') throw Errors.conflict('Chưa nối Zalo: chưa chọn nhóm nhận tin được', { code: 'NO_PROVIDER' });
      if (!/^[A-Za-z0-9_.:-]+$/.test(i.group)) throw Errors.validation('Mã nhóm chỉ gồm chữ không dấu, số và . _ : -', { code: 'GROUP_INVALID', field: 'group' });
      await sql`INSERT INTO kiot_zalo_nhom (tenant_id, chi_nhanh, nhom, updated_by) VALUES (${t}::bigint, ${i.branch}, ${i.group}, ${ctx.actor.id})
        ON CONFLICT (tenant_id, chi_nhanh) DO UPDATE SET nhom = excluded.nhom, updated_by = excluded.updated_by, updated_at = now()`.execute(tx);
    }
    return (await find())!;
  },
});
