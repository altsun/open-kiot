// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 01:10 PM Johnny Chu - Chu Hoàng Anh] L2-KM2 — quản lý chương trình khuyến mại của cửa hàng: danh sách, lưu (thêm / sửa cả chương trình), lưu trữ. Máy tính khuyến mại ở retail-kernel; đơn cũ đã chụp mã và tên nên không đổi theo.
import { sql } from 'kysely';
import { z } from 'zod';
import { ulidFrom } from '@bizcity/contracts';
import { defineAction, type ActionContext } from '@bizcity/platform/core/actions';
import { Errors } from '@bizcity/platform/core/errors';
import { budgetLevel } from '@open-kiot/retail-kernel';
import { money, qty } from '../ban-hang/doc.js';
import type { Tx } from '../ban-hang/nap.js';
import { ITEM, itemsOf, KINDS, optionsIn, ruleIn, ruleMismatch } from '../khuyen-mai/luat.js';
import { COUNTED, PROGRAM_COLS, type ProgramRow } from '../khuyen-mai/nap.js';

const PATH = '/api/v1/kiot/khuyen-mai';
const AT = z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2})$/, 'Thời điểm ISO 8601 kèm múi giờ').nullable().default(null);
const body = {
  code: z.string().trim().regex(/^[A-Za-z0-9_.-]{1,40}$/, 'Mã chương trình: chữ, số, dấu . _ -'), name: z.string().trim().min(1).max(200), kind: z.enum(KINDS),
  active: z.boolean().default(false), auto_apply: z.boolean().default(true), priority: z.number().int().min(0).max(100000).default(100),
  start_at: AT, end_at: AT, branches: z.array(z.string().regex(/^[A-Z0-9_.-]{1,20}$/)).max(500).default([]), allow_stack: z.boolean().default(false),
  options: optionsIn.default({}), rules: z.array(ruleIn).min(1).max(500),
};
const program = z.object({ id: z.string(), code: z.string(), name: z.string(), kind: z.enum(KINDS), active: z.boolean(), auto_apply: z.boolean(), priority: z.number(), start_at: z.string().nullable(), end_at: z.string().nullable(),
  branches: z.array(z.string()), allow_stack: z.boolean(), options: optionsIn, rules: z.array(ruleIn), version: z.number(), archived: z.boolean(), updated_by: z.string(), updated_at: z.string(), used_total: z.number(),
  // [2026-12-27 02:49 PM Johnny Chu - Chu Hoàng Anh] L2-KM4 — đã dùng theo ĐVT gốc và tiền giảm, để so với hạn mức; mức ngân sách: '' còn, near từ 80%, over quá 100%
  used_gift_qty: z.string(), used_discount_qty: z.string(), used_discount: z.string(), budget_level: z.enum(['', 'near', 'over']) });
type Out = z.infer<typeof program>;
interface Used { used: { orders: number; gift: string; dq: string; discount: string } }
const view = (r: ProgramRow & Used): Out => ({ id: r.id, code: r.code, name: r.name, kind: r.kind, active: r.active, auto_apply: r.auto_apply, priority: r.priority, start_at: r.start_at?.toISOString() ?? null, end_at: r.end_at?.toISOString() ?? null,
  branches: r.chi_nhanh, allow_stack: r.allow_stack, options: r.options, rules: r.rules, version: r.version, archived: r.archived_at !== null, updated_by: r.updated_by, updated_at: r.updated_at.toISOString(), used_total: r.used.orders, used_gift_qty: qty(r.used.gift), used_discount_qty: qty(r.used.dq), used_discount: money(r.used.discount), budget_level: budgetLevel(r.used.discount, r.options.limits?.budget) });
const txOf = (ctx: ActionContext) => ctx.data.tx as unknown as Tx;
/** Phần đã dùng, tính trên đơn chưa huỷ và chưa trả hết. */
const USED = sql`(SELECT json_build_object('orders', count(DISTINCT u.sale_id)::int, 'gift', coalesce(sum(u.qty_base) FILTER (WHERE u.gift_key <> '' AND u.gift_key NOT LIKE 'cheapest:%'), 0)::text,
  'dq', coalesce(sum(u.qty_base) FILTER (WHERE u.gift_key = ''), 0)::text, 'discount', coalesce(sum(u.discount), 0)::text) FROM kiot_sale_khuyen_mai u JOIN kiot_sale s ON s.id = u.sale_id AND s.tenant_id = u.tenant_id WHERE u.tenant_id = kiot_khuyen_mai.tenant_id AND u.program_id = kiot_khuyen_mai.id AND ${COUNTED}) AS used`;

async function load(ctx: ActionContext, id: string): Promise<Out> {
  const { rows } = await sql<ProgramRow & Used>`SELECT ${PROGRAM_COLS}, ${USED} FROM kiot_khuyen_mai WHERE tenant_id = ${ctx.tenant.id}::bigint AND id = ${id}`.execute(txOf(ctx));
  if (!rows[0]) throw Errors.notFound(`chương trình ${id}`);
  return view(rows[0]);
}

export const promoListAction = defineAction({
  id: 'kiot.promo.list', title: 'Danh sách chương trình khuyến mại',
  permission: 'kiot:ban-hang-xem', effect: 'read', idempotency: 'natural',
  input: z.object({ status: z.enum(['active', 'inactive', 'archived', 'all']).default('all'), q: z.string().trim().max(100).default(''), limit: z.coerce.number().int().min(1).max(200).default(100), after: ITEM.optional() }),
  output: z.object({ items: z.array(program), next: z.string().nullable() }),
  expose: { http: { method: 'GET', path: PATH }, mcp: false, ai: 'read' },
  async handler(ctx, i) {
    const p = `%${i.q.replace(/[\\%_]/g, '\\$&')}%`;
    const { rows } = await sql<ProgramRow & Used>`SELECT ${PROGRAM_COLS}, ${USED} FROM kiot_khuyen_mai
      WHERE tenant_id = ${ctx.tenant.id}::bigint AND (archived_at IS NOT NULL) = ${i.status === 'archived'} AND (${!['active', 'inactive'].includes(i.status)} OR active = ${i.status === 'active'})
        AND (${i.q} = '' OR code ILIKE ${p} OR name ILIKE ${p}) AND (${i.after ?? null}::text IS NULL OR id < ${i.after ?? null}) ORDER BY kiot_khuyen_mai.id DESC LIMIT ${i.limit + 1}`.execute(txOf(ctx));
    const page = rows.slice(0, i.limit);
    return { items: page.map(view), next: rows.length > i.limit ? page[page.length - 1]!.id : null };
  },
});

async function assertItems(ctx: ActionContext, rules: z.infer<typeof ruleIn>[], scope: readonly string[]): Promise<void> {
  const ids = [...new Set([...itemsOf(rules).all, ...scope])];
  const found = new Set((await sql<{ id: string }>`SELECT id FROM cc_items WHERE tenant_id = ${ctx.tenant.id}::bigint AND id = ANY(${ids}::text[])`.execute(txOf(ctx))).rows.map((r) => r.id));
  const missing = ids.filter((x) => !found.has(x));
  if (missing.length) throw Errors.validation('Có mặt hàng không nằm trong danh mục', { code: 'ITEM_UNKNOWN', items: missing });
}

export const promoSaveAction = defineAction({
  id: 'kiot.promo.save', title: 'Lưu chương trình khuyến mại',
  permission: 'kiot:gia-sua', effect: 'write', idempotency: 'required', sideEffects: ['documents'],
  input: z.object({ id: ITEM.optional(), version: z.number().int().min(1).optional(), ...body }), output: program,
  expose: { http: { method: 'POST', path: PATH }, mcp: false, ai: 'deny' },
  async handler(ctx, i) {
    const odd = ruleMismatch(i.kind, i.rules);
    if (odd) throw Errors.validation(odd, { code: 'RULE_KIND', field: 'rules' });
    if (i.start_at && i.end_at && Date.parse(i.start_at) >= Date.parse(i.end_at)) throw Errors.validation('Ngày bắt đầu phải trước ngày kết thúc', { code: 'RANGE_INVALID' });
    await assertItems(ctx, i.rules, i.options.scope_items ?? []);
    const tx = txOf(ctx), t = ctx.tenant.id, id = i.id ?? ulidFrom(Date.now(), crypto.getRandomValues(new Uint8Array(10)));
    const taken = (await sql<{ id: string }>`SELECT id FROM kiot_khuyen_mai WHERE tenant_id = ${t}::bigint AND code = ${i.code} AND archived_at IS NULL AND id <> ${id}`.execute(tx)).rows[0];
    if (taken) throw Errors.conflict(`Mã ${i.code} đang dùng cho chương trình khác`, { code: 'CODE_TAKEN', field: 'code' });
    const rules = JSON.stringify(i.rules), options = JSON.stringify(i.options);
    if (i.id === undefined) {
      await sql`INSERT INTO kiot_khuyen_mai (tenant_id, id, code, name, kind, active, auto_apply, priority, start_at, end_at, chi_nhanh, allow_stack, options, rules, created_by, updated_by)
        VALUES (${t}::bigint, ${id}, ${i.code}, ${i.name}, ${i.kind}, ${i.active}, ${i.auto_apply}, ${i.priority}, ${i.start_at}::timestamptz, ${i.end_at}::timestamptz, ${i.branches}::text[], ${i.allow_stack}, ${options}::jsonb, ${rules}::jsonb, ${ctx.actor.id}, ${ctx.actor.id})`.execute(tx);
      return load(ctx, id);
    }
    const { numAffectedRows } = await sql`UPDATE kiot_khuyen_mai SET code = ${i.code}, name = ${i.name}, kind = ${i.kind}, active = ${i.active}, auto_apply = ${i.auto_apply}, priority = ${i.priority}, start_at = ${i.start_at}::timestamptz, end_at = ${i.end_at}::timestamptz,
        chi_nhanh = ${i.branches}::text[], allow_stack = ${i.allow_stack}, options = ${options}::jsonb, rules = ${rules}::jsonb, version = version + 1, updated_by = ${ctx.actor.id}, updated_at = now()
      WHERE tenant_id = ${t}::bigint AND id = ${id} AND version = ${i.version ?? 0} AND archived_at IS NULL`.execute(tx);
    if (numAffectedRows !== 1n) {
      const cur = await load(ctx, id);
      throw Errors.conflict(cur.archived ? 'Chương trình đã lưu trữ' : 'Chương trình vừa được người khác sửa: tải lại rồi sửa tiếp', { code: cur.archived ? 'ARCHIVED' : 'VERSION_CONFLICT', version: cur.version });
    }
    return load(ctx, id);
  },
});

export const promoArchiveAction = defineAction({
  id: 'kiot.promo.archive', title: 'Lưu trữ chương trình khuyến mại',
  permission: 'kiot:gia-sua', effect: 'write', idempotency: 'required', sideEffects: ['documents'],
  input: z.object({ id: ITEM }), output: program,
  expose: { http: { method: 'POST', path: `${PATH}/:id/luu-tru` }, mcp: false, ai: 'deny' },
  async handler(ctx, { id }) {
    await sql`UPDATE kiot_khuyen_mai SET archived_at = now(), active = false, version = version + 1, updated_by = ${ctx.actor.id}, updated_at = now() WHERE tenant_id = ${ctx.tenant.id}::bigint AND id = ${id} AND archived_at IS NULL`.execute(txOf(ctx));
    return load(ctx, id);
  },
});
