// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-28 06:04 PM Johnny Chu - Chu Hoàng Anh] L1-TOI-THIEU — mức tối thiểu riêng của từng chi nhánh, và mức hiệu lực cho màn bán báo sớm trước khi thu tiền (open-pos@104b3075:react/src/features/checkout/checkout.ts:45).
import { z } from 'zod';
import { sql } from 'kysely';
import { defineAction, type ActionContext } from '@bizcity/platform/core/actions';
import { Errors } from '@bizcity/platform/core/errors';
import { QUAY } from '../actions/ban-hang-doc.js';
import { assertCounterStaff, loadQuay, quayBranch, type Tx } from '../ban-hang/nap.js';
import { MAX_MIN, minAt, PATH } from './tong-toi-thieu.js';

const BRANCH_PATH = `${PATH}/chi-nhanh`, row = z.object({ branch: z.string(), min_total: z.number().int().nullable().describe('null = theo mức chung') });
const txOf = (ctx: ActionContext) => ctx.data.tx as unknown as Tx;
async function rowsOf(ctx: ActionContext): Promise<z.infer<typeof row>[]> {
  const t = ctx.tenant.id;
  const { rows } = await sql<z.infer<typeof row>>`SELECT b.branch, m.muc AS min_total FROM (SELECT DISTINCT chi_nhanh AS branch FROM kiot_quay WHERE tenant_id = ${t}::bigint AND archived_at IS NULL) b
    LEFT JOIN kiot_toi_thieu_chi_nhanh m ON m.tenant_id = ${t}::bigint AND m.chi_nhanh = b.branch ORDER BY b.branch`.execute(txOf(ctx));
  return rows.filter((r) => ctx.branchScope === null || ctx.branchScope === undefined || ctx.branchScope.includes(r.branch));
}

export const saleMinTotalAction = defineAction({
  id: 'kiot.sale.min-total', title: 'Tổng đơn tối thiểu ở quầy', permission: 'kiot:ban-hang-lap', effect: 'read', idempotency: 'natural',
  input: z.object({ quay: QUAY }), output: z.object({ min_total: z.number().int().describe('0 = tắt') }),
  expose: { http: { method: 'GET', path: '/api/v1/kiot/ban-hang/don-toi-thieu' }, mcp: false, ai: 'read' }, branchOf: (ctx, i) => quayBranch(txOf(ctx), ctx.tenant.id, i.quay),
  async handler(ctx, i) {
    const quay = await loadQuay(txOf(ctx), ctx.tenant.id, i.quay);
    await assertCounterStaff(txOf(ctx), ctx.tenant.id, quay.code, ctx.actor.id);
    return { min_total: await minAt(ctx, quay.chiNhanh) };
  },
});
export const branchMinListAction = defineAction({
  id: 'kiot.min-total.branches', title: 'Xem tổng đơn tối thiểu riêng của các chi nhánh', permission: 'kiot:cau-hinh-xem', effect: 'read', idempotency: 'natural',
  input: z.object({}), output: z.object({ items: z.array(row) }), expose: { http: { method: 'GET', path: BRANCH_PATH }, mcp: false, ai: 'read' },
  handler: async (ctx) => ({ items: await rowsOf(ctx) }),
});
export const branchMinSetAction = defineAction({
  id: 'kiot.min-total.branch-set', title: 'Đổi tổng đơn tối thiểu riêng của chi nhánh', permission: 'kiot:cau-hinh-sua', effect: 'write', idempotency: 'required', sideEffects: ['settings'],
  input: z.object({ branch: z.string().regex(/^[A-Z0-9_.-]{0,20}$/), min_total: z.number().int().min(0).max(MAX_MIN).nullable().describe('null = bỏ mức riêng, theo mức chung') }), output: row,
  expose: { http: { method: 'PUT', path: BRANCH_PATH }, mcp: false, ai: 'deny' }, branchOf: async (_ctx, i) => i.branch || null,
  evidence: { objectType: 'kiot.min-total', objectId: (i) => i.branch || 'chung' },
  async handler(ctx, i) {
    const tx = txOf(ctx), t = ctx.tenant.id;
    if (!(await rowsOf(ctx)).some((r) => r.branch === i.branch)) throw Errors.notFound(`chi nhánh ${i.branch || '(chung)'}`);
    if (i.min_total === null) await sql`DELETE FROM kiot_toi_thieu_chi_nhanh WHERE tenant_id = ${t}::bigint AND chi_nhanh = ${i.branch}`.execute(tx);
    else await sql`INSERT INTO kiot_toi_thieu_chi_nhanh (tenant_id, chi_nhanh, muc, updated_by) VALUES (${t}::bigint, ${i.branch}, ${i.min_total}, ${ctx.actor.id})
      ON CONFLICT (tenant_id, chi_nhanh) DO UPDATE SET muc = excluded.muc, updated_by = excluded.updated_by, updated_at = now()`.execute(tx);
    return i;
  },
});
