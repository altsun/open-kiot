// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-28 02:06 AM Johnny Chu - Chu Hoàng Anh] L3-DANH-MUC-BAN — màn bán duyệt hàng theo nhóm; chủ chọn nhóm nào hiện ở quầy của từng chi nhánh.
import { z } from 'zod';
import { sql } from 'kysely';
import { defineAction, type ActionContext } from '@bizcity/platform/core/actions';
import { Errors } from '@bizcity/platform/core/errors';
import { browseTree } from '@open-kiot/retail-kernel';
import { atCounter, foundItem, QUAY, today } from '../actions/ban-hang-doc.js';
import { itemsById, money, qty } from '../ban-hang/doc.js';
import { assertCounterStaff, loadQuay, quayBranch, type Tx } from '../ban-hang/nap.js';
import { activeGroups, browse, groupCounts, shownGroups, type BrowseHit } from './nap.js';

const txOf = (ctx: ActionContext) => ctx.data.tx as unknown as Tx;
const node = z.object({ code: z.string(), name: z.string(), parent: z.string().nullable(), depth: z.number(), count: z.number().describe('mặt hàng nằm đúng ở nhóm này'), total: z.number().describe('gồm nhóm con') });
const sale = { permission: 'kiot:ban-hang-lap' as const, effect: 'read' as const, idempotency: 'natural' as const, branchOf: (ctx: ActionContext, i: { quay: string }) => quayBranch(txOf(ctx), ctx.tenant.id, i.quay) };

export const saleGroupsAction = defineAction({
  id: 'kiot.sale.groups', title: 'Nhóm hàng hiện ở màn bán', ...sale, input: z.object({ quay: QUAY }),
  output: z.object({ groups: z.array(node), chosen: z.array(z.string()).describe('nhóm chủ chọn cho hiện; rỗng = hiện mọi nhóm') }),
  expose: { http: { method: 'GET', path: '/api/v1/kiot/ban-hang/nhom-hang' }, mcp: true, ai: 'read' },
  async handler(ctx, i) {
    const tx = txOf(ctx), t = ctx.tenant.id, quay = await loadQuay(tx, t, i.quay);
    await assertCounterStaff(tx, t, quay.code, ctx.actor.id);
    const chosen = await shownGroups(tx, t, quay.chiNhanh);
    return { groups: browseTree(await activeGroups(tx, t), await groupCounts(tx, t), chosen), chosen };
  },
});

export const saleBrowseAction = defineAction({
  id: 'kiot.sale.browse', title: 'Hàng của một nhóm ở màn bán: chiến lược, dưới 24 tháng, bán chạy, tồn lâu', ...sale,
  input: z.object({ quay: QUAY, group: z.string().trim().max(64).default(''), filter: z.enum(['strategic', 'under_24m', 'all', 'best_selling', 'idle_stock']).default('strategic'),
    period: z.string().max(10).default('').describe('bán chạy: today, 3days, 7days, 30days; tồn lâu: idle3, idle7'), page: z.coerce.number().int().min(1).max(10_000).default(1), per_page: z.coerce.number().int().min(1).max(200).default(24) }),
  output: z.object({ total: z.number(), page: z.number(), per_page: z.number(), period: z.string(),
    items: z.array(foundItem.extend({ qty_sold: z.string().optional(), revenue: z.string().optional(), idle_days: z.number().nullable().optional().describe('null = chưa bán lần nào trong 180 ngày'), stock_value: z.string().optional() })) }),
  expose: { http: { method: 'GET', path: '/api/v1/kiot/ban-hang/theo-nhom' }, mcp: true, ai: 'read' },
  async handler(ctx, i) {
    let found = { total: 0, period: '', hits: [] as BrowseHit[] };
    const { items } = await atCounter(ctx, i.quay, async (tx, quay) => {
      found = await browse(tx, ctx.tenant.id, quay, today(), i);
      const by = new Map((await itemsById(tx, ctx.tenant.id, quay.kho, found.hits.map((h) => h.id))).map((x) => [x.id, x]));
      return found.hits.flatMap((h) => by.get(h.id) ?? []);
    });
    const extra = new Map(found.hits.map((h) => [h.id, h]));
    return { total: found.total, page: i.page, per_page: i.per_page, period: found.period, items: items.map((x) => {
      const h = extra.get(x.item_id)!;
      return { ...x, exact: false, ...(h.qty_sold === undefined ? {} : { qty_sold: qty(h.qty_sold), revenue: money(h.revenue!) }), ...(h.stock_value === undefined ? {} : { idle_days: h.idle_days ?? null, stock_value: h.stock_value }) };
    }) };
  },
});

const PATH = '/api/v1/kiot/cai-dat/nhom-hien', row = z.object({ branch: z.string(), chosen: z.array(z.string()) });
async function rowsOf(ctx: ActionContext): Promise<z.infer<typeof row>[]> {
  const { rows } = await sql<{ branch: string; chosen: string[] }>`SELECT b.branch, coalesce(n.nhom, '{}') AS chosen FROM (SELECT DISTINCT chi_nhanh AS branch FROM kiot_quay WHERE tenant_id = ${ctx.tenant.id}::bigint AND archived_at IS NULL) b
    LEFT JOIN kiot_nhom_hien n ON n.tenant_id = ${ctx.tenant.id}::bigint AND n.chi_nhanh = b.branch ORDER BY b.branch`.execute(txOf(ctx));
  return rows.filter((r) => ctx.branchScope === null || ctx.branchScope === undefined || ctx.branchScope.includes(r.branch));
}
export const shownGroupsListAction = defineAction({
  id: 'kiot.sale-groups.list', title: 'Xem nhóm hàng hiện ở màn bán của các chi nhánh', permission: 'kiot:cau-hinh-xem', effect: 'read', idempotency: 'natural',
  input: z.object({}), output: z.object({ groups: z.array(node), items: z.array(row) }), expose: { http: { method: 'GET', path: PATH }, mcp: false, ai: 'read' },
  handler: async (ctx) => ({ groups: browseTree(await activeGroups(txOf(ctx), ctx.tenant.id), await groupCounts(txOf(ctx), ctx.tenant.id), []), items: await rowsOf(ctx) }),
});
export const shownGroupsSetAction = defineAction({
  id: 'kiot.sale-groups.set', title: 'Chọn nhóm hàng hiện ở màn bán của chi nhánh', permission: 'kiot:cau-hinh-sua', effect: 'write', idempotency: 'required', sideEffects: ['settings'],
  input: z.object({ branch: z.string().regex(/^[A-Z0-9_.-]{0,20}$/), chosen: z.array(z.string().min(1).max(64)).max(500).describe('rỗng = hiện mọi nhóm') }), output: row,
  expose: { http: { method: 'PUT', path: PATH }, mcp: false, ai: 'deny' }, branchOf: async (_ctx, i) => i.branch || null,
  evidence: { objectType: 'kiot.sale-groups', objectId: (i) => i.branch || 'chung' },
  async handler(ctx, i) {
    const tx = txOf(ctx), t = ctx.tenant.id, chosen = [...new Set(i.chosen)];
    if (!(await rowsOf(ctx)).some((r) => r.branch === i.branch)) throw Errors.notFound(`chi nhánh ${i.branch || '(chung)'}`);
    const known = new Set((await activeGroups(tx, t)).map((g) => g.code)), bad = chosen.filter((c) => !known.has(c));
    if (bad.length) throw Errors.validation(`Nhóm hàng không có hoặc đã ngừng dùng: ${bad.slice(0, 5).join(', ')}`, { code: 'GROUP_UNKNOWN', groups: bad });
    await sql`INSERT INTO kiot_nhom_hien (tenant_id, chi_nhanh, nhom, updated_by) VALUES (${t}::bigint, ${i.branch}, ${chosen}::text[], ${ctx.actor.id})
      ON CONFLICT (tenant_id, chi_nhanh) DO UPDATE SET nhom = excluded.nhom, updated_by = excluded.updated_by, updated_at = now()`.execute(tx);
    return { branch: i.branch, chosen };
  },
});
