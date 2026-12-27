// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-28 12:11 AM Johnny Chu - Chu Hoàng Anh] L2-TRA-DUYET — xem, khai luật nhận trả của từng chi nhánh: mã số thuế, kho hàng trả lại, hạn trả riêng, có nhận đơn cửa hàng khác không.
import { z } from 'zod';
import { sql } from 'kysely';
import { defineAction, type ActionContext } from '@bizcity/platform/core/actions';
import { Errors } from '@bizcity/platform/core/errors';
import { taxDigits } from '@open-kiot/retail-kernel';
import type { Tx } from '../ban-hang/nap.js';
import { returnDays, sellsFrom } from './luat.js';

const PATH = '/api/v1/kiot/cai-dat/tra-hang';
const row = z.object({ branch: z.string(), tax_code: z.string(), bad_kho: z.string(), return_days: z.number().nullable().describe('null = theo hạn trả chung'), accept_other: z.boolean(), reason: z.string(), by: z.string(), changed_at: z.string().nullable() });
type RuleRow = z.infer<typeof row>;
async function rulesOf(ctx: ActionContext): Promise<RuleRow[]> {
  const { rows } = await sql<Omit<RuleRow, 'changed_at'> & { changed_at: Date | null }>`SELECT b.branch, coalesce(l.tax_code, '') AS tax_code, coalesce(l.bad_kho, '') AS bad_kho, l.return_days, coalesce(l.accept_other, true) AS accept_other,
      coalesce(l.reason, '') AS reason, coalesce(l.updated_by_name, '') AS by, l.updated_at AS changed_at
    FROM (SELECT DISTINCT chi_nhanh AS branch FROM kiot_quay WHERE tenant_id = ${ctx.tenant.id}::bigint AND archived_at IS NULL) b
    LEFT JOIN kiot_luat_tra l ON l.tenant_id = ${ctx.tenant.id}::bigint AND l.chi_nhanh = b.branch ORDER BY b.branch`.execute(ctx.data.tx as unknown as Tx);
  return rows.filter((r) => !ctx.branchScope || ctx.branchScope.includes(r.branch)).map((r) => ({ ...r, changed_at: r.changed_at?.toISOString() ?? null }));
}

export const returnRuleListAction = defineAction({
  id: 'kiot.return-rule.list', title: 'Xem luật nhận trả hàng của các chi nhánh', permission: 'kiot:cau-hinh-xem', effect: 'read', idempotency: 'natural',
  input: z.object({}), output: z.object({ default_days: z.number(), items: z.array(row) }), expose: { http: { method: 'GET', path: PATH }, mcp: false, ai: 'read' },
  handler: async (ctx) => ({ default_days: await returnDays(ctx.data.tx as never, ctx.tenant.id), items: await rulesOf(ctx) }),
});

export const returnRuleSetAction = defineAction({
  id: 'kiot.return-rule.set', title: 'Khai luật nhận trả hàng của chi nhánh', permission: 'kiot:cau-hinh-sua', effect: 'write', idempotency: 'required', sideEffects: ['settings'],
  input: z.object({ branch: z.string().regex(/^[A-Z0-9_.-]{0,20}$/), tax_code: z.string().trim().max(20), bad_kho: z.string().regex(/^[A-Z0-9_.-]{0,20}$/, 'Mã kho gồm chữ hoa, số, gạch'), return_days: z.number().int().min(0).max(60).nullable(),
    accept_other: z.boolean(), reason: z.string().trim().min(3).max(300) }), output: row,
  expose: { http: { method: 'PUT', path: PATH }, mcp: false, ai: 'deny' }, branchOf: async (_ctx, i) => i.branch || null,
  evidence: { objectType: 'kiot.return-rule', objectId: (i) => i.branch || 'chung' },
  async handler(ctx, i) {
    const tx = ctx.data.tx as unknown as Tx, t = ctx.tenant.id, find = async () => (await rulesOf(ctx)).find((r) => r.branch === i.branch);
    if (!(await find())) throw Errors.notFound(`chi nhánh ${i.branch || '(chung)'}`);
    const tax = taxDigits(i.tax_code);
    if (i.tax_code !== '' && ![10, 12, 13].includes(tax.length)) throw Errors.validation('Mã số thuế có 10, 12 hoặc 13 số', { code: 'TAX_CODE_INVALID', field: 'tax_code' });
    const quay = i.bad_kho ? await sellsFrom(tx, t, i.bad_kho) : null;
    if (quay) throw Errors.validation(`Kho ${i.bad_kho} đang là kho bán của quầy ${quay}: hàng lỗi về đó sẽ bị bán lại`, { code: 'RETURN_BAD_KHO_SELLS', field: 'bad_kho', quay });
    await sql`INSERT INTO kiot_luat_tra (tenant_id, chi_nhanh, tax_code, bad_kho, return_days, accept_other, reason, updated_by, updated_by_name)
      VALUES (${t}::bigint, ${i.branch}, ${tax}, ${i.bad_kho}, ${i.return_days}, ${i.accept_other}, ${i.reason}, ${ctx.actor.id}, ${ctx.actor.name.slice(0, 200)})
      ON CONFLICT (tenant_id, chi_nhanh) DO UPDATE SET tax_code = excluded.tax_code, bad_kho = excluded.bad_kho, return_days = excluded.return_days, accept_other = excluded.accept_other,
        reason = excluded.reason, updated_by = excluded.updated_by, updated_by_name = excluded.updated_by_name, updated_at = now()`.execute(tx);
    return (await find())!;
  },
});
