// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-28 03:35 AM Johnny Chu - Chu Hoàng Anh] L1-LY-DO-QUA — đơn tặng ít hơn mức chương trình: bắt lý do khi thu ngân tự hạ quà, ghi mức cho / thực tặng / lý do cùng đơn
import { sql } from 'kysely';
import { z } from 'zod';
import { Errors } from '@bizcity/platform/core/errors';
import { giftShortfalls, type GiftShortfall } from '@open-kiot/retail-kernel';
import type { PromoResult } from './khuyen-mai.js';
import type { Tx } from './nap.js';

export const shortfallsOut = z.array(z.object({ program_id: z.string(), code: z.string(), name: z.string(), sku: z.string(), item_name: z.string(), unit: z.string(), entitled: z.string(), given: z.string(), reason: z.string() }));
type Row = z.infer<typeof shortfallsOut>[number];
const num = (v: string) => (v.includes('.') ? v.replace(/\.?0+$/, '') : v);

/** Kiểm lúc chốt đơn. Thiếu lý do ⇒ 400 kèm khoá các suất quà để màn hình chỉ đúng dòng. */
export function checkShortfalls(gifts: Parameters<typeof giftShortfalls>[0], lowered: Record<string, number>, reasons: Record<string, string>): GiftShortfall[] {
  const { rows, missing } = giftShortfalls(gifts, lowered, reasons);
  if (missing.length) throw Errors.validation(`Đã hạ quà chương trình mà thiếu lý do: ${missing.map((g) => `${g.sku} (${num(g.qty)}/${num(g.entitled)})`).join(', ')}. Sửa lại số quà để nhập lý do rồi thanh toán`, { code: 'GIFT_REASON_REQUIRED', gift_keys: missing.map((g) => g.key) });
  return rows;
}

export function viewShortfalls(p: PromoResult | null): Row[] {
  if (!p) return [];
  const item = new Map([...p.items.values()].map((i) => [i.sku, i.name])), program = new Map(p.loaded.programs((x) => x).map((x) => [x.id, x]));
  return p.shortfalls.map((s) => ({ program_id: s.programId, code: program.get(s.programId)!.code, name: program.get(s.programId)!.name, sku: s.sku, item_name: item.get(s.sku) ?? '', unit: s.unit, entitled: num(s.entitled), given: num(s.given), reason: s.reason }));
}

export async function insertShortfalls(tx: Tx, tenantId: string, docRef: string, p: PromoResult): Promise<void> {
  const id = new Map([...p.items.values()].map((i) => [i.sku, i.itemId]));
  for (const s of viewShortfalls(p)) {
    await sql`INSERT INTO kiot_sale_tang_thieu (tenant_id, sale_id, program_id, program_code, program_name, item_id, sku, item_name, unit, entitled, given, reason)
      SELECT tenant_id, id, ${s.program_id}, ${s.code}, ${s.name}, ${id.get(s.sku)!}, ${s.sku}, ${s.item_name}, ${s.unit}, ${s.entitled}::numeric, ${s.given}::numeric, ${s.reason}
        FROM kiot_sale WHERE tenant_id = ${tenantId}::bigint AND doc_ref = ${docRef}`.execute(tx);
  }
}

export const readShortfalls = async (tx: Tx, tenantId: string, saleId: string): Promise<Row[]> => (await sql<Row>`
  SELECT program_id, program_code AS code, program_name AS name, sku, item_name, unit, trim_scale(entitled)::text AS entitled, trim_scale(given)::text AS given, reason
    FROM kiot_sale_tang_thieu WHERE tenant_id = ${tenantId}::bigint AND sale_id = ${saleId}::bigint ORDER BY id`.execute(tx)).rows;
