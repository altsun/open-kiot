// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 09:48 PM Johnny Chu - Chu Hoàng Anh] P5-HDDT-24 — mã hàng dưới 24 tháng: khai, tra, và xét quà của dòng nào không lên hoá đơn. PORT open-pos@104b3075:functions/class-tgs-pos-global-products.php:1362-1425, functions/class-tgs-pos-order-handler.php:145-213.
import { z } from 'zod';
import { sql } from 'kysely';
import { defineAction, type ActionContext } from '@bizcity/platform/core/actions';
import { Errors } from '@bizcity/platform/core/errors';
import type { ReviewLine } from '@open-kiot/retail-kernel';
import type { Tx } from '../ban-hang/nap.js';

const PATH = '/api/v1/kiot/cai-dat/hang-duoi-24';
const txOf = (ctx: ActionContext) => ctx.data.tx as unknown as Tx;

/** Những mã trong `skus` thuộc nhóm dưới 24 tháng. */
export async function under24Of(tx: Tx, tenantId: string, skus: readonly string[]): Promise<Set<string>> {
  if (skus.length === 0) return new Set();
  const { rows } = await sql<{ sku: string }>`SELECT sku FROM kiot_hang_duoi_24 WHERE tenant_id = ${tenantId}::bigint AND sku = ANY(${[...new Set(skus)]}::text[])`.execute(tx);
  return new Set(rows.map((r) => r.sku));
}

export interface AgeLine { line_key: string; item_id: string; sku: string; is_gift: boolean }
export interface AgeView { /** Hàng bán (không phải quà) dưới 24 tháng. */ main: ReadonlySet<string>; giftOf: (l: AgeLine) => ReviewLine['gift'] }
// [2026-12-27 11:40 PM Johnny Chu - Chu Hoàng Anh] L2-Z24 — tách phần luật khỏi phần đọc đơn đã lưu, để lúc chốt đơn dùng đúng luật này
/** Mã dòng quà → các mặt hàng mua của chương trình đã tặng nó. */
export type GiftParents = ReadonlyMap<string, readonly string[]>;
// [2026-12-28 06:49 PM Johnny Chu - Chu Hoàng Anh] L3-QUA-CHUA-RO — quà không rõ hàng chính thì không tự bỏ, chỉ cảnh báo (open-pos@104b3075:PLAN_TAX_GIFT_PARENT_LINK_UNDER24.md:108-117, assets/js/pos-payment.js:1352-1398)
/** Quà của chương trình khai theo mặt hàng thì xét đúng mặt hàng đó; quà cả đơn, quà tay, quà đổi điểm thì xét cả đơn. `orphans`: quà không còn dấu vết nguồn; quà mà đơn không bán hàng chính nào của nó cũng là không rõ. */
export async function ageOf(tx: Tx, tenantId: string, lines: readonly AgeLine[], parents: GiftParents, orphans: ReadonlySet<string> = new Set()): Promise<AgeView> {
  const sold = lines.filter((l) => !l.is_gift), young = await under24Of(tx, tenantId, sold.map((l) => l.sku));
  const soldItems = new Set(sold.map((l) => l.item_id)), youngItems = new Set(sold.filter((l) => young.has(l.sku)).map((l) => l.item_id));
  return { main: young, giftOf: (l) => {
    if (!l.is_gift) return undefined;
    const p = parents.get(l.line_key);
    if (p ? !p.some((id) => soldItems.has(id)) : orphans.has(l.line_key)) return { scope: 'unknown' };
    return p ? { scope: 'line', parentUnder24: p.some((id) => youngItems.has(id)) } : { scope: 'order' };
  } };
}
/** Như trên, cho đơn đã lưu. */
export async function ageView(tx: Tx, tenantId: string, docRef: string, lines: readonly AgeLine[]): Promise<AgeView> {
  const { rows } = await sql<{ line_key: string; main_items: string[] | null; traced: boolean }>`SELECT l.line_key, k.main_items, k.line_key IS NOT NULL OR l.manual_reason <> '' OR l.reward_key <> '' AS traced
      FROM kiot_sale s JOIN kiot_sale_line l ON l.sale_id = s.id AND l.tenant_id = s.tenant_id AND l.is_gift
      LEFT JOIN LATERAL (SELECT x.line_key, x.main_items FROM kiot_sale_khuyen_mai x WHERE x.tenant_id = l.tenant_id AND x.sale_id = l.sale_id AND x.line_key = l.line_key AND x.gift_key <> '' ORDER BY x.main_items = '{}' LIMIT 1) k ON true
     WHERE s.tenant_id = ${tenantId}::bigint AND s.doc_ref = ${docRef}`.execute(tx);
  return ageOf(tx, tenantId, lines, new Map(rows.filter((r) => r.main_items?.length).map((r) => [r.line_key, r.main_items!])), new Set(rows.filter((r) => !r.traced).map((r) => r.line_key)));
}

const SKU = z.string().trim().min(1).max(100);
export const under24ListAction = defineAction({
  id: 'kiot.under24.list', title: 'Xem mã hàng dưới 24 tháng', permission: 'kiot:cau-hinh-xem', effect: 'read', idempotency: 'natural',
  input: z.object({ q: z.string().max(100).default(''), page: z.coerce.number().int().min(1).default(1), size: z.coerce.number().int().min(1).max(200).default(50) }),
  output: z.object({ items: z.array(z.object({ sku: z.string(), name: z.string() })), total: z.number().int(), page: z.number().int(), size: z.number().int() }),
  expose: { http: { method: 'GET', path: PATH }, mcp: false, ai: 'read' },
  async handler(ctx, i) {
    const like = `%${i.q.trim().replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
    const found = sql`FROM kiot_hang_duoi_24 u LEFT JOIN cc_items c ON c.tenant_id = u.tenant_id AND c.code = u.sku WHERE u.tenant_id = ${ctx.tenant.id}::bigint AND (u.sku ILIKE ${like} OR c.name ILIKE ${like})`;
    const total = (await sql<{ n: number }>`SELECT count(*)::int AS n ${found}`.execute(txOf(ctx))).rows[0]!.n;
    const { rows } = await sql<{ sku: string; name: string }>`SELECT u.sku, coalesce(c.name, '') AS name ${found} ORDER BY u.sku LIMIT ${i.size} OFFSET ${(i.page - 1) * i.size}`.execute(txOf(ctx));
    return { items: rows, total, page: i.page, size: i.size };
  },
});

export const under24SetAction = defineAction({
  id: 'kiot.under24.set', title: 'Thêm hoặc bỏ mã hàng dưới 24 tháng', permission: 'kiot:cau-hinh-sua', effect: 'write', idempotency: 'required', sideEffects: ['settings'],
  input: z.object({ add: z.array(SKU).max(1000).default([]), remove: z.array(SKU).max(1000).default([]) }), output: z.object({ added: z.number().int(), removed: z.number().int() }),
  expose: { http: { method: 'PUT', path: PATH }, mcp: false, ai: 'deny' },
  async handler(ctx, i) {
    const tx = txOf(ctx), t = ctx.tenant.id, add = [...new Set(i.add)], remove = [...new Set(i.remove)];
    const { rows } = await sql<{ sku: string }>`SELECT x.sku FROM unnest(${add}::text[]) x(sku) WHERE NOT EXISTS (SELECT 1 FROM cc_items c WHERE c.tenant_id = ${t}::bigint AND c.code = x.sku) ORDER BY 1`.execute(tx);
    if (rows.length) throw Errors.validation(`Không có mã hàng: ${rows.slice(0, 10).map((r) => r.sku).join(', ')}${rows.length > 10 ? ` và ${rows.length - 10} mã khác` : ''}`, { code: 'SKU_UNKNOWN', skus: rows.map((r) => r.sku) });
    const gone = await sql`DELETE FROM kiot_hang_duoi_24 WHERE tenant_id = ${t}::bigint AND sku = ANY(${remove}::text[])`.execute(tx);
    const put = await sql`INSERT INTO kiot_hang_duoi_24 (tenant_id, sku, created_by) SELECT ${t}::bigint, x, ${ctx.actor.id} FROM unnest(${add}::text[]) x ON CONFLICT DO NOTHING`.execute(tx);
    return { added: Number(put.numAffectedRows ?? 0), removed: Number(gone.numAffectedRows ?? 0) };
  },
});
