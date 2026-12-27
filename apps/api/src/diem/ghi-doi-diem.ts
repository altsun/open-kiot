// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 05:21 PM Johnny Chu - Chu Hoàng Anh] L2-DOI-DIEM — ghi phần đổi điểm trong giao dịch của đơn: trừ điểm và dùng voucher lúc lập đơn, phát voucher khi đơn hoàn tất, huỷ đơn chờ thì trả lại. Theo open-ketoan@e387cf7f4:modules/loyalty/api/subscribers/order-recorded.ts.
import { createHash } from 'node:crypto';
import { sql } from 'kysely';
import { z } from 'zod';
import { Errors } from '@bizcity/platform/core/errors';
import { pointExpiry, takePoints } from '@open-kiot/retail-kernel';
import { money } from '../ban-hang/doc.js';
import type { Tx } from '../ban-hang/nap.js';
import { issueAuto } from '../voucher/tren-don.js';
import type { RedeemPlan } from './doi-diem.js';
import { addEntry, earnForSale, expireDue, lockAccount, lotsOf } from './so-diem.js';

export const saleLoyaltyOut = z.object({ points_redeemed: z.string(), rewards: z.array(z.object({ key: z.string(), kind: z.string(), name: z.string(), points: z.number(), line_key: z.string() })),
  vouchers_used: z.array(z.object({ code: z.string(), name: z.string(), amount: z.string() })),
  vouchers_issued: z.array(z.object({ code: z.string(), name: z.string(), discount_type: z.string(), discount_value: z.string(), max_discount: z.string(), min_order: z.string(), expires_at: z.string().nullable() })) });
interface TakenReward { key: string; kind: 'gift' | 'voucher'; name: string; points: number; line_key: string; policy: string; qty: number; type: string; value: string; max: string; min_order: string; use_days: number }

/** Lập đơn: trừ điểm theo lô, đánh dấu voucher đã dùng. Gọi sau khi đã khoá kho và ghi đầu đơn. */
export async function recordRedeem(tx: Tx, t: string, docRef: string, customer: string | undefined, plan: RedeemPlan, by: string): Promise<void> {
  const saleId = (await sql<{ id: string }>`SELECT id::text FROM kiot_sale WHERE tenant_id = ${t}::bigint AND doc_ref = ${docRef}`.execute(tx)).rows[0]!.id, points = plan.quote.points;
  if (points > 0) {
    const now = new Date().toISOString(), code = customer!, lineOf = [...plan.gifts];
    await lockAccount(tx, t, code);
    await expireDue(tx, t, code, now);
    const takes = takePoints(await lotsOf(tx, t, code), points, now);
    if (!takes) throw Errors.conflict('Điểm của khách không còn đủ để đổi (vừa dùng ở đơn khác, hoặc phiếu trả vừa trừ lại điểm đơn cũ): bớt phần đổi điểm', { code: 'POINTS_SHORT', need: points });
    const rewards: TakenReward[] = plan.quote.rewards.map((r) => { const at = r.kind === 'gift' ? lineOf.shift()!.lineKey : '', w = r.reward;
      return { key: r.key, kind: r.kind, name: w.name, points: r.points, line_key: at, policy: r.policy, qty: w.qty, type: w.discount_type, value: w.discount_value, max: w.max_discount, min_order: w.min_order, use_days: w.use_days }; });
    await addEntry(tx, t, { code, kind: 'redeem', points: `-${points}`, ref: `redeem:${docRef}`, by, saleId, meta: { rewards }, takes });
  }
  if (!plan.voucher) return;
  const { row, amount, shares } = plan.voucher;
  const done = await sql`UPDATE kiot_point_voucher SET status = 'used', used_sale_id = ${saleId}::bigint, updated_at = now() WHERE tenant_id = ${t}::bigint AND id = ${row.id}::bigint AND status = 'active' RETURNING id`.execute(tx);
  if (!done.rows.length) throw Errors.conflict(`Voucher ${row.code} vừa được dùng ở đơn khác`, { code: 'VOUCHER_USED' });
  await sql`INSERT INTO kiot_sale_voucher (tenant_id, sale_id, kind, code, name, amount, shares)
    VALUES (${t}::bigint, ${saleId}::bigint, 'points', ${row.code}, ${row.name}, ${amount}::numeric, ${JSON.stringify(Object.fromEntries(shares))}::jsonb)`.execute(tx);
}

/** Mã voucher suy từ đơn, phần thưởng và thứ tự: cùng đơn luôn ra cùng mã. */
const voucherCode = (policy: string, docRef: string, key: string, n: number) => `${policy.toUpperCase()}-${createHash('sha256').update(`${docRef}|${key}|${n}`).digest('hex').slice(0, 10).toUpperCase()}`;

/** Đơn hoàn tất (thu đủ, hoặc tiền QR vừa về): tích điểm và phát voucher khách đã đổi. Trả số điểm đã tích. */
export async function completeSale(tx: Tx, t: string, docRef: string, by: string): Promise<string> {
  const e = (await sql<{ sale_id: string; code: string; rewards: TakenReward[] }>`SELECT s.id::text AS sale_id, e.partner_code AS code, e.meta->'rewards' AS rewards
    FROM kiot_sale s JOIN kiot_point_entry e ON e.tenant_id = s.tenant_id AND e.ref_key = 'redeem:' || s.doc_ref WHERE s.tenant_id = ${t}::bigint AND s.doc_ref = ${docRef} AND s.sale_status = 'confirmed'`.execute(tx)).rows[0];
  let n = 0;
  for (const r of e?.rewards ?? []) for (let k = 0; r.kind === 'voucher' && k < r.qty; k++) {
    await sql`INSERT INTO kiot_point_voucher (tenant_id, code, name, partner_code, discount_type, discount_value, max_discount, min_order, expires_at, issued_sale_id)
      VALUES (${t}::bigint, ${voucherCode(r.policy, docRef, r.key, n++)}, ${r.name}, ${e!.code}, ${r.type}, ${r.value}::numeric, ${r.max}::numeric, ${r.min_order}::numeric,
              ${pointExpiry(new Date().toISOString(), r.use_days)}::timestamptz, ${e!.sale_id}::bigint)`.execute(tx);
  }
  await issueAuto(tx, t, docRef, by); // L2-VOUCHER — voucher lần mua sau
  return earnForSale(tx, t, docRef, by);
}

/** Huỷ đơn chờ tiền: điểm đã đổi về đúng hạn dùng cũ của từng lô, voucher đã dùng thành còn dùng được. */
export async function undoRedeem(tx: Tx, t: string, docRef: string, by: string): Promise<void> {
  const { rows } = await sql<{ code: string; sale_id: string; lot: string; points: string; expires_at: Date | null }>`SELECT e.partner_code AS code, e.sale_id::text, k.lot_id::text AS lot, k.points::text, l.expires_at
    FROM kiot_point_entry e JOIN kiot_point_take k ON k.tenant_id = e.tenant_id AND k.entry_id = e.id JOIN kiot_point_entry l ON l.tenant_id = k.tenant_id AND l.id = k.lot_id
    WHERE e.tenant_id = ${t}::bigint AND e.ref_key = ${`redeem:${docRef}`} ORDER BY k.id`.execute(tx);
  if (rows[0]) await lockAccount(tx, t, rows[0].code);
  for (const r of rows) await addEntry(tx, t, { code: r.code, kind: 'adjust', points: r.points, ref: `redeem-void:${docRef}:${r.lot}`, by, saleId: r.sale_id, expiresAt: r.expires_at?.toISOString() ?? null, note: 'Huỷ đơn: trả lại điểm đã đổi' });
  await sql`UPDATE kiot_point_voucher v SET status = 'active', used_sale_id = NULL, updated_at = now() FROM kiot_sale s
    WHERE s.tenant_id = ${t}::bigint AND s.doc_ref = ${docRef} AND v.tenant_id = s.tenant_id AND v.used_sale_id = s.id`.execute(tx);
}

/** Phần điểm và voucher của một đơn, cho chốt đơn và xem đơn. */
export async function saleLoyalty(tx: Tx, t: string, docRef: string): Promise<z.infer<typeof saleLoyaltyOut>> {
  type V = { code: string; name: string; discount_type: string; discount_value: string; max_discount: string; min_order: string; expires_at: string | null };
  const r = (await sql<{ points: string; rewards: TakenReward[]; used: { code: string; name: string; amount: string }[]; issued: V[] }>`SELECT
      coalesce((SELECT (-e.points)::text FROM kiot_point_entry e WHERE e.tenant_id = s.tenant_id AND e.ref_key = 'redeem:' || s.doc_ref), '0') AS points,
      coalesce((SELECT e.meta->'rewards' FROM kiot_point_entry e WHERE e.tenant_id = s.tenant_id AND e.ref_key = 'redeem:' || s.doc_ref), '[]'::jsonb) AS rewards,
      coalesce((SELECT json_agg(json_build_object('code', v.code, 'name', v.name, 'amount', v.amount::text) ORDER BY v.id) FROM kiot_sale_voucher v WHERE v.tenant_id = s.tenant_id AND v.sale_id = s.id AND v.kind = 'points'), '[]'::json) AS used,
      coalesce((SELECT json_agg(json_build_object('code', v.code, 'name', v.name, 'discount_type', v.discount_type, 'discount_value', v.discount_value::text, 'max_discount', v.max_discount::text, 'min_order', v.min_order::text, 'expires_at', v.expires_at) ORDER BY v.id)
        FROM kiot_point_voucher v WHERE v.tenant_id = s.tenant_id AND v.issued_sale_id = s.id), '[]'::json) AS issued
    FROM kiot_sale s WHERE s.tenant_id = ${t}::bigint AND s.doc_ref = ${docRef}`.execute(tx)).rows[0]!;
  return { points_redeemed: money(r.points), rewards: r.rewards.map((x) => ({ key: x.key, kind: x.kind, name: x.name, points: x.points, line_key: x.line_key })), vouchers_used: r.used.map((v) => ({ ...v, amount: money(v.amount) })),
    vouchers_issued: r.issued.map((v) => ({ ...v, discount_value: money(v.discount_value), max_discount: money(v.max_discount), min_order: money(v.min_order), expires_at: v.expires_at && new Date(v.expires_at).toISOString() })) };
}
