// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 03:08 PM Johnny Chu - Chu Hoàng Anh] L4-LO-1 — tồn theo lô của các mặt hàng đang có lô (open-pos dnLots, open-ketoan bizcity_read.lot_on_hand). Phần không lô tính ra, không lưu (ADR-0012 §4).
import { sql } from 'kysely';
import { z } from 'zod';
import { defineAction } from '@bizcity/platform/core/actions';
import { lotOrder, noLotQty } from '@open-kiot/retail-kernel';
import type { Tx } from '../ban-hang/nap.js';
import { qty } from '../chuyen-kho/nap.js';
import { today } from '../quy/nap.js';
import { doc, get, mo, noi } from './chung.js';
import type { PhamVi } from './nap.js';

interface Dong { kho: string; item_id: string; sku: string; name: string; unit: string; on_hand: string; lot_id: string; lot_no: string; exp_date: string | null; first_date: string; qty: string }
/** Mỗi dòng một lô còn hàng, kèm tồn cả mặt hàng. `q` khớp mã hoặc tên; `sku` khớp đúng. */
export async function dongLo(tx: Tx, v: PhamVi, o: { q?: string; skus?: readonly string[] } = {}): Promise<Dong[]> {
  const q = o.q ? `%${o.q.replace(/[\\%_]/g, (c) => `\\${c}`)}%` : null, skus = o.skus?.length ? [...o.skus] : null;
  return (await sql<Dong>`WITH ton AS (SELECT kho, item_id, lot_id, sum(qty_base) AS q FROM kiot_lot_move WHERE tenant_id = ${v.t}::bigint AND kho = ANY(${v.khos}::text[]) GROUP BY 1, 2, 3 HAVING sum(qty_base) > 0)
    SELECT ton.kho, ton.item_id, i.code AS sku, i.name, i.uom AS unit, coalesce(b.qty_base, 0)::text AS on_hand, l.id::text AS lot_id, l.lot_no, to_char(l.exp_date, 'YYYY-MM-DD') AS exp_date, to_char(l.first_date, 'YYYY-MM-DD') AS first_date, ton.q::text AS qty
      FROM ton JOIN kiot_lot l ON l.id = ton.lot_id JOIN cc_items i ON i.tenant_id = ${v.t}::bigint AND i.id = ton.item_id
      LEFT JOIN kiot_stock_balance b ON b.tenant_id = i.tenant_id AND b.item_id = ton.item_id AND b.kho = ton.kho
     WHERE (${q}::text IS NULL OR i.code ILIKE ${q} OR i.name ILIKE ${q}) AND (${skus}::text[] IS NULL OR i.code = ANY(${skus}::text[])) ORDER BY i.name, i.code, ton.kho`.execute(tx)).rows;
}
export const daysLeft = (exp: string | null, day: string): number | null => (exp ? Math.round((Date.parse(exp) - Date.parse(day)) / 86_400_000) : null);

export const tonLoAction = defineAction({
  id: 'kiot.stock-lot.list', title: 'Tồn theo lô và hạn dùng', ...doc, expose: get('lo'),
  input: z.object({ ...noi, q: z.string().trim().max(100).default(''), sku: z.string().trim().max(2000).default('').describe('Đúng mã, cách nhau dấu phẩy') }),
  output: z.object({ khos: z.array(z.string()), rows: z.array(z.object({ kho: z.string(), item_id: z.string(), sku: z.string(), name: z.string(), unit: z.string(), on_hand: z.string(),
    no_lot: z.string().describe('Tồn − tổng các lô; âm khi bán quá phần lô còn hạn'), lots: z.array(z.object({ lot_no: z.string(), exp_date: z.string().nullable(), qty: z.string(), days_left: z.number().nullable() })) })) }),
  async handler(ctx, i) {
    const { tx, v } = await mo(ctx, i), ngay = today(), nhom = new Map<string, Dong[]>();
    for (const r of await dongLo(tx, v, { q: i.q, skus: i.sku.split(',').map((x) => x.trim()).filter(Boolean) })) nhom.set(`${r.kho}|${r.item_id}`, [...(nhom.get(`${r.kho}|${r.item_id}`) ?? []), r]);
    return { khos: v.khos, rows: [...nhom.values()].map((ds) => {
      const { kho, item_id, sku, name, unit, on_hand } = ds[0]!, lots = ds.map((r) => ({ ...r, lotId: r.lot_id, expDate: r.exp_date, firstDate: r.first_date })).sort(lotOrder);
      return { kho, item_id, sku, name, unit, on_hand: qty(on_hand), no_lot: noLotQty(on_hand, lots), lots: lots.map((l) => ({ lot_no: l.lot_no, exp_date: l.exp_date, qty: qty(l.qty), days_left: daysLeft(l.exp_date, ngay) })) };
    }) };
  },
});
