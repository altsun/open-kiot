// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 02:31 PM Johnny Chu - Chu Hoàng Anh] L4-KE — cấu hình sắp xếp kệ kiểm kho của chi nhánh: đọc, lưu (rỗng = xoá), chi nhánh khác đã có cấu hình, lấy cấu hình đó về xem (chưa lưu). open-pos class-tgs-pos-ajax-shelf-layout.php.
//   OpenPOS một site một cấu hình; Kiot một chi nhánh một cấu hình. Xem kệ của chi nhánh khác được phép như OpenPOS: chỉ có thứ tự mã, không tồn, không giá.
import { sql } from 'kysely';
import { z } from 'zod';
import { defineAction } from '@bizcity/platform/core/actions';
import { Errors } from '@bizcity/platform/core/errors';
import { cleanShelves, MAX_SHELF_SKUS, shelfSkuCount, type Shelf } from '@open-kiot/retail-kernel';
import type { Tx } from '../ban-hang/nap.js';
import { chiNhanh } from '../dinh-muc/nap.js';
import { fundBranch } from '../quy/nap.js';

const Cn = z.string().regex(/^([A-Z0-9_.-]{1,20})?$/), out = z.object({ chi_nhanh: z.string(), shelves: z.array(z.object({ name: z.string(), skus: z.array(z.string()) })), updated_at: z.string().nullable() });
const doc = { permission: 'kiot:ton-kho-xem' as const, effect: 'read' as const, idempotency: 'natural' as const };
const get = (path: string) => ({ http: { method: 'GET' as const, path: `/api/v1/kiot/ton-kho/ke${path}` }, mcp: true, ai: 'read' as const });

async function nap(tx: Tx, t: string, cn: string) {
  const r = (await sql<{ shelves: Shelf[]; updated_at: Date }>`SELECT shelves, updated_at FROM kiot_ke_kiem WHERE tenant_id = ${t}::bigint AND chi_nhanh = ${cn}`.execute(tx)).rows[0];
  return { chi_nhanh: cn, shelves: r?.shelves ?? [], updated_at: r?.updated_at.toISOString() ?? null };
}
export const keXemAction = defineAction({
  id: 'kiot.shelf-layout.get', title: 'Cấu hình sắp xếp kệ kiểm kho của chi nhánh', ...doc, expose: get(''), input: z.object({ chi_nhanh: Cn.optional() }), output: out,
  handler: async (ctx, i) => { const tx = ctx.data.tx as unknown as Tx; return nap(tx, ctx.tenant.id, await chiNhanh(tx, ctx.tenant.id, ctx.branchScope, i.chi_nhanh)); },
});
export const keLuuAction = defineAction({
  id: 'kiot.shelf-layout.save', title: 'Lưu cấu hình sắp xếp kệ kiểm kho; danh sách rỗng là xoá cấu hình', permission: 'kiot:ke-kiem-sua', effect: 'write', idempotency: 'required', sideEffects: ['settings'],
  input: z.object({ chi_nhanh: Cn.optional(), shelves: z.array(z.object({ name: z.string().max(500).default(''), skus: z.array(z.string().max(500)).max(MAX_SHELF_SKUS) })).max(2000) }), output: out,
  expose: { http: { method: 'POST', path: '/api/v1/kiot/ton-kho/ke' }, mcp: false, ai: 'deny' }, evidence: { objectType: 'kiot.shelf-layout', objectId: (_i, o) => `kiot.shelf-layout:${o.chi_nhanh || '-'}` },
  async handler(ctx, i) {
    const tx = ctx.data.tx as unknown as Tx, t = ctx.tenant.id, cn = await chiNhanh(tx, t, ctx.branchScope, i.chi_nhanh), ke = cleanShelves(i.shelves);
    if (!ke.length) await sql`DELETE FROM kiot_ke_kiem WHERE tenant_id = ${t}::bigint AND chi_nhanh = ${cn}`.execute(tx);
    else await sql`INSERT INTO kiot_ke_kiem (tenant_id, chi_nhanh, shelves, sku_count, updated_by) VALUES (${t}::bigint, ${cn}, ${JSON.stringify(ke)}::jsonb, ${shelfSkuCount(ke)}, ${ctx.actor.id})
      ON CONFLICT (tenant_id, chi_nhanh) DO UPDATE SET shelves = EXCLUDED.shelves, sku_count = EXCLUDED.sku_count, updated_by = EXCLUDED.updated_by, updated_at = now()`.execute(tx);
    return nap(tx, t, cn);
  },
});
export const keNguonAction = defineAction({
  id: 'kiot.shelf-layout.sources', title: 'Chi nhánh khác đã có cấu hình kệ kiểm kho', ...doc, expose: get('/nguon'), input: z.object({ chi_nhanh: Cn.optional() }),
  output: z.object({ chi_nhanh: z.string(), sources: z.array(z.object({ chi_nhanh: z.string(), count: z.number(), shelves: z.number(), updated_at: z.string() })) }),
  async handler(ctx, i) {
    const tx = ctx.data.tx as unknown as Tx, t = ctx.tenant.id, cn = await chiNhanh(tx, t, ctx.branchScope, i.chi_nhanh);
    const { rows } = await sql<{ chi_nhanh: string; count: number; shelves: number; updated_at: Date }>`SELECT k.chi_nhanh, k.sku_count AS count, jsonb_array_length(k.shelves) AS shelves, k.updated_at FROM kiot_ke_kiem k
      WHERE k.tenant_id = ${t}::bigint AND k.chi_nhanh <> ${cn} AND EXISTS (SELECT 1 FROM kiot_quay q WHERE q.tenant_id = k.tenant_id AND q.chi_nhanh = k.chi_nhanh) ORDER BY k.updated_at DESC, k.chi_nhanh`.execute(tx);
    return { chi_nhanh: cn, sources: rows.map((r) => ({ ...r, updated_at: r.updated_at.toISOString() })) };
  },
});
export const keLayAction = defineAction({
  id: 'kiot.shelf-layout.from', title: 'Lấy cấu hình kệ của chi nhánh khác về trình sửa, chưa lưu', ...doc, expose: get('/tu'), input: z.object({ tu_chi_nhanh: Cn }), output: out,
  async handler(ctx, i) {
    const tx = ctx.data.tx as unknown as Tx, r = await nap(tx, ctx.tenant.id, await fundBranch(tx, ctx.tenant.id, i.tu_chi_nhanh));
    if (!r.shelves.length) throw Errors.notFound(`cấu hình kệ của chi nhánh ${i.tu_chi_nhanh}`);
    return r;
  },
});
