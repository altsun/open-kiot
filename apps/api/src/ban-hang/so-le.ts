// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-28 02:06 AM Johnny Chu - Chu Hoàng Anh] L1-SO-LE — bán số lượng lẻ: công tắc của cửa hàng, ĐVT nào được bán số lẻ, và chỗ kiểm duy nhất lúc báo giá / lập đơn (gọi từ lap-don.ts#price). Đơn đã lập không đi qua đây nên vẫn đổi, trả, thu nợ, in được. ADAPT open-pos@104b3075:react/packages/pos-core/src/units.ts:15-20.
import { z } from 'zod';
import { sql } from 'kysely';
import { defineAction, type ActionContext } from '@bizcity/platform/core/actions';
import { Errors } from '@bizcity/platform/core/errors';
import { setSetting } from '@bizcity/platform/core/settings';
import { QTY_DECIMALS, findUnit, qtyDecimalsOf, qtyFits, type SaleItem } from '@open-kiot/retail-kernel';
import { DECIMAL_QTY_KEY, switchOn } from './cai-dat.js';
import type { Tx } from './nap.js';

type Db = Parameters<typeof switchOn>[0];
const PATH = '/api/v1/kiot/cai-dat/ban-so-le';
const txOf = (ctx: ActionContext) => ctx.data.tx as unknown as Tx;
const keyOf = (item: string, unit: string) => JSON.stringify([item, unit]);

/** ĐVT nào trong các mặt hàng này đang được bán số lẻ; công tắc tắt thì không ĐVT nào. */
export async function decimalUnits(tx: Tx, tenantId: string, ids: readonly string[]): Promise<(item: string, unit: string) => boolean> {
  if (ids.length === 0 || !(await switchOn(tx as unknown as Db, tenantId, DECIMAL_QTY_KEY))) return () => false;
  const { rows } = await sql<{ item_id: string; unit: string }>`SELECT item_id, unit FROM kiot_dvt_so_le WHERE tenant_id = ${tenantId}::bigint AND item_id = ANY(${[...new Set(ids)]}::text[])`.execute(tx);
  const on = new Set(rows.map((r) => keyOf(r.item_id, r.unit)));
  return (item, unit) => on.has(keyOf(item, unit));
}

/** Dòng của đơn đang lập: ĐVT được bán số lẻ thì tối đa 3 chữ số lẻ, còn lại phải là số nguyên. Số sai khuôn hoặc mặt hàng không bán được thì để báo giá tự nói. */
export async function assertQtyDecimals(tx: Tx, tenantId: string, lines: readonly { line_key: string; item_id: string; unit?: string; qty: string }[], items: ReadonlyMap<string, Pick<SaleItem, 'name' | 'units'>>): Promise<void> {
  const odd = lines.filter((l) => /\.\d*[1-9]/.test(l.qty));
  if (odd.length === 0) return;
  const may = await decimalUnits(tx, tenantId, odd.map((l) => l.item_id));
  for (const l of odd) {
    const it = items.get(l.item_id), unit = it && (findUnit(it.units, l.unit)?.unit ?? l.unit); // tên ĐVT gửi lên khớp như báo giá (L3-QUET-MAY-CHU)
    if (!it || !unit || !/^\d+\.\d{1,4}$/.test(l.qty)) continue;
    const allowed = may(l.item_id, unit);
    if (qtyFits(l.qty, qtyDecimalsOf(allowed))) continue;
    throw Errors.validation(allowed ? `${it.name}: số lượng tối đa ${QTY_DECIMALS} chữ số lẻ` : `${it.name} (${unit}) chỉ bán theo số nguyên`, { code: allowed ? 'QTY_DECIMALS' : 'QTY_WHOLE', line_key: l.line_key, unit });
  }
}

const row = z.object({ item_id: z.string(), sku: z.string(), name: z.string(), unit: z.string(), ratio: z.string(), allowed: z.boolean() });
export const decimalQtyGetAction = defineAction({
  id: 'kiot.decimal-qty.get', title: 'Xem công tắc bán số lẻ và các ĐVT được bán số lẻ', permission: 'kiot:cau-hinh-xem', effect: 'read', idempotency: 'natural',
  input: z.object({ q: z.string().max(100).default(''), page: z.coerce.number().int().min(1).default(1), size: z.coerce.number().int().min(1).max(200).default(50) }),
  output: z.object({ on: z.boolean(), items: z.array(row), total: z.number().int(), page: z.number().int(), size: z.number().int() }),
  expose: { http: { method: 'GET', path: PATH }, mcp: false, ai: 'read' },
  async handler(ctx, i) {
    const tx = txOf(ctx), t = ctx.tenant.id, q = i.q.trim(), like = `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
    // không gõ gì ⇒ chỉ các ĐVT đã đánh dấu; gõ mã hoặc tên ⇒ mọi ĐVT của hàng khớp
    const found = sql`FROM cc_items c
        CROSS JOIN LATERAL (SELECT c.uom AS unit, 1::numeric AS ratio UNION SELECT u.unit, u.ratio FROM cc_item_units u WHERE u.tenant_id = c.tenant_id AND u.item_id = c.id AND u.retired_at IS NULL AND u.unit <> c.uom) u
        LEFT JOIN kiot_dvt_so_le d ON d.tenant_id = c.tenant_id AND d.item_id = c.id AND d.unit = u.unit
       WHERE c.tenant_id = ${t}::bigint AND c.status <> 'retired' AND ${q === '' ? sql`d.id IS NOT NULL` : sql`(c.code ILIKE ${like} OR c.name ILIKE ${like})`}`;
    const total = (await sql<{ n: number }>`SELECT count(*)::int AS n ${found}`.execute(tx)).rows[0]!.n;
    const { rows } = await sql<z.infer<typeof row>>`SELECT c.id AS item_id, c.code AS sku, c.name, u.unit, trim_scale(u.ratio)::text AS ratio, d.id IS NOT NULL AS allowed ${found}
       ORDER BY c.code, u.ratio, u.unit LIMIT ${i.size} OFFSET ${(i.page - 1) * i.size}`.execute(tx);
    return { on: await switchOn(tx as unknown as Db, t, DECIMAL_QTY_KEY), items: rows, total, page: i.page, size: i.size };
  },
});

const pick = z.array(z.object({ item_id: z.string().regex(/^[0-9A-HJKMNP-TV-Z]{26}$/), unit: z.string().min(1).max(20) })).max(500).default([]);
export const decimalQtySetAction = defineAction({
  id: 'kiot.decimal-qty.set', title: 'Bật tắt bán số lẻ, đánh dấu ĐVT được bán số lẻ', permission: 'kiot:cau-hinh-sua', effect: 'write', idempotency: 'required', sideEffects: ['settings'],
  input: z.object({ on: z.boolean().optional(), reason: z.string().trim().max(500).optional(), add: pick, remove: pick }),
  output: z.object({ on: z.boolean(), added: z.number().int(), removed: z.number().int() }),
  expose: { http: { method: 'PUT', path: PATH }, mcp: false, ai: 'deny' },
  async handler(ctx, i) {
    const tx = txOf(ctx), db = tx as unknown as Db, t = ctx.tenant.id;
    if (i.on !== undefined) {
      if ((i.reason ?? '').length < 3) throw Errors.validation('Ghi lý do đổi công tắc, ít nhất 3 ký tự', { code: 'REASON_REQUIRED' });
      await setSetting(db, { tenantId: t, actor: ctx.actor.id, can: (p) => ctx.can(p as `${string}:${string}`) }, DECIMAL_QTY_KEY, { value: i.on ? 'on' : 'off', reason: i.reason! });
    }
    const cols = (xs: typeof i.add) => [xs.map((x) => x.item_id), xs.map((x) => x.unit)] as const, [addIds, addUnits] = cols(i.add), [offIds, offUnits] = cols(i.remove);
    const { rows: bad } = await sql<{ unit: string }>`SELECT x.unit FROM unnest(${addIds}::text[], ${addUnits}::text[]) x(item_id, unit)
       WHERE NOT EXISTS (SELECT 1 FROM cc_items c WHERE c.tenant_id = ${t}::bigint AND c.id = x.item_id AND (c.uom = x.unit
         OR EXISTS (SELECT 1 FROM cc_item_units u WHERE u.tenant_id = c.tenant_id AND u.item_id = c.id AND u.unit = x.unit AND u.retired_at IS NULL)))`.execute(tx);
    if (bad.length) throw Errors.validation(`Mặt hàng không có ĐVT: ${bad.slice(0, 10).map((r) => r.unit).join(', ')}`, { code: 'UNIT_UNKNOWN' });
    const gone = await sql`DELETE FROM kiot_dvt_so_le d USING unnest(${offIds}::text[], ${offUnits}::text[]) x(item_id, unit) WHERE d.tenant_id = ${t}::bigint AND d.item_id = x.item_id AND d.unit = x.unit`.execute(tx);
    const put = await sql`INSERT INTO kiot_dvt_so_le (tenant_id, item_id, unit, created_by) SELECT DISTINCT ${t}::bigint, x.item_id, x.unit, ${ctx.actor.id} FROM unnest(${addIds}::text[], ${addUnits}::text[]) x(item_id, unit) ON CONFLICT DO NOTHING`.execute(tx);
    return { on: await switchOn(db, t, DECIMAL_QTY_KEY), added: Number(put.numAffectedRows ?? 0), removed: Number(gone.numAffectedRows ?? 0) };
  },
});
