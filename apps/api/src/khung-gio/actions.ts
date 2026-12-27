// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 06:37 PM Johnny Chu - Chu Hoàng Anh] P5-KG — xem và đổi khung giờ bán của từng chi nhánh.
import { z } from 'zod';
import { sql } from 'kysely';
import { defineAction, type ActionContext } from '@bizcity/platform/core/actions';
import { Errors } from '@bizcity/platform/core/errors';
import { DEFAULT_SALE_WINDOW, normTime } from '@open-kiot/retail-kernel';
import type { Tx } from '../ban-hang/nap.js';

const PATH = '/api/v1/kiot/cai-dat/khung-gio';
const row = z.object({ branch: z.string(), open: z.string(), close: z.string(), custom: z.boolean().describe('false = đang theo mặc định') });
type Row = z.infer<typeof row>;
async function rowsOf(ctx: ActionContext): Promise<Row[]> {
  const t = ctx.tenant.id, d = DEFAULT_SALE_WINDOW;
  const { rows } = await sql<Row>`SELECT b.branch, coalesce(g.open, ${d.open}) AS open, coalesce(g.close, ${d.close}) AS close, g.open IS NOT NULL AS custom
    FROM (SELECT DISTINCT chi_nhanh AS branch FROM kiot_quay WHERE tenant_id = ${t}::bigint AND archived_at IS NULL) b
    LEFT JOIN kiot_khung_gio g ON g.tenant_id = ${t}::bigint AND g.chi_nhanh = b.branch ORDER BY b.branch`.execute(ctx.data.tx as unknown as Tx);
  return rows.filter((r) => ctx.branchScope === null || ctx.branchScope === undefined || ctx.branchScope.includes(r.branch));
}

export const saleWindowListAction = defineAction({
  id: 'kiot.sale-window.list', title: 'Xem khung giờ bán của các chi nhánh', permission: 'kiot:cau-hinh-xem', effect: 'read', idempotency: 'natural',
  input: z.object({}), output: z.object({ items: z.array(row) }), expose: { http: { method: 'GET', path: PATH }, mcp: false, ai: 'read' },
  handler: async (ctx) => ({ items: await rowsOf(ctx) }),
});

export const saleWindowSetAction = defineAction({
  id: 'kiot.sale-window.set', title: 'Đổi khung giờ bán của chi nhánh', permission: 'kiot:cau-hinh-sua', effect: 'write', idempotency: 'required', sideEffects: ['settings'],
  input: z.object({ branch: z.string().regex(/^[A-Z0-9_.-]{0,20}$/), open: z.string().max(10).describe('HH:MM; để trống cả hai giờ = về mặc định'), close: z.string().max(10) }), output: row,
  expose: { http: { method: 'PUT', path: PATH }, mcp: false, ai: 'deny' }, branchOf: async (_ctx, i) => i.branch || null,
  evidence: { objectType: 'kiot.sale-window', objectId: (i) => i.branch || 'chung' },
  async handler(ctx, i) {
    const tx = ctx.data.tx as unknown as Tx, t = ctx.tenant.id, find = async () => (await rowsOf(ctx)).find((r) => r.branch === i.branch);
    if (!(await find())) throw Errors.notFound(`chi nhánh ${i.branch || '(chung)'}`);
    if (!i.open.trim() && !i.close.trim()) await sql`DELETE FROM kiot_khung_gio WHERE tenant_id = ${t}::bigint AND chi_nhanh = ${i.branch}`.execute(tx);
    else {
      const open = normTime(i.open), close = normTime(i.close);
      if (!open || !close) throw Errors.validation('Giờ phải có dạng HH:MM, từ 00:00 tới 23:59', { code: 'TIME_INVALID', field: open ? 'close' : 'open' });
      await sql`INSERT INTO kiot_khung_gio (tenant_id, chi_nhanh, open, close, updated_by) VALUES (${t}::bigint, ${i.branch}, ${open}, ${close}, ${ctx.actor.id})
        ON CONFLICT (tenant_id, chi_nhanh) DO UPDATE SET open = excluded.open, close = excluded.close, updated_by = excluded.updated_by, updated_at = now()`.execute(tx);
    }
    return (await find())!;
  },
});
