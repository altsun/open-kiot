// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-28 09:05 AM Johnny Chu - Chu Hoàng Anh] L1-LUOT-KM — hạn mức LƯỢT của mọi loại chương trình (kế toán NT-BH-025): một lượt = một đơn có áp chương trình ở cửa hàng. Hết lượt thì báo ngay lúc báo giá và không nhận đơn còn áp (open-pos@104b3075:react/src/features/checkout/promoQuota.ts).
import { sql } from 'kysely';
import { Errors } from '@bizcity/platform/core/errors';
import type { Tx } from '../ban-hang/nap.js';
import { COUNTED, type ProgramRow } from './nap.js';

export interface Quota { scope: 'shop' | 'customer'; quota: number; used: number }
/** Lượt đã dùng của các chương trình có khai hạn mức lượt; đơn chờ tiền có tính, đơn huỷ hoặc trả hết thì không. Chỉ gọi sau khi đã khoá dòng chương trình (lúc chốt đơn). */
export async function quotasAt(tx: Tx, tenantId: string, branch: string, customer: string | undefined, rows: readonly ProgramRow[]): Promise<Map<string, Quota[]>> {
  const mine = rows.filter((r) => r.options.limits?.uses);
  if (!mine.length) return new Map();
  const used = new Map((await sql<{ id: string; shop: number; customer: number }>`
    SELECT k.program_id AS id, (count(DISTINCT k.sale_id) FILTER (WHERE q.chi_nhanh = ${branch}))::int AS shop, (count(DISTINCT k.sale_id) FILTER (WHERE s.partner_code = ${customer ?? ''}))::int AS customer
      FROM kiot_sale_khuyen_mai k JOIN kiot_sale s ON s.id = k.sale_id AND s.tenant_id = k.tenant_id JOIN kiot_quay q ON q.id = s.quay_id AND q.tenant_id = s.tenant_id
     WHERE k.tenant_id = ${tenantId}::bigint AND k.program_id = ANY(${mine.map((r) => r.id)}::text[]) AND ${COUNTED} GROUP BY 1`.execute(tx)).rows.map((u) => [u.id, u]));
  return new Map(mine.map((r) => {
    const u = r.options.limits!.uses!, n = used.get(r.id), shop = u.shops?.[branch] ?? u.per_shop;
    return [r.id, [...(shop === undefined ? [] : [{ scope: 'shop' as const, quota: shop, used: n?.shop ?? 0 }]),
      ...(u.per_customer === undefined || customer === undefined ? [] : [{ scope: 'customer' as const, quota: u.per_customer, used: n?.customer ?? 0 }])]];
  }));
}

export interface Spent extends Quota { program_id: string; code: string; text: string }
/** Chương trình đang áp mà đã hết lượt, kèm câu cho thu ngân. */
export const spentOf = (applied: readonly { programId: string; code: string }[], quotas: ReadonlyMap<string, readonly Quota[]>): Spent[] => applied.flatMap((a) => {
  const q = quotas.get(a.programId)?.find((x) => x.used >= x.quota);
  return q ? [{ program_id: a.programId, code: a.code, ...q, text: `Khuyến mại ${a.code} đã hết lượt ${q.scope === 'shop' ? 'ở cửa hàng' : 'của khách này'} (đã dùng ${q.used}/${q.quota}). Bỏ khuyến mại đó khỏi đơn hoặc chọn khuyến mại khác rồi thanh toán lại` }] : [];
});
export function assertQuota(spent: readonly Spent[]): void {
  if (spent.length) throw Errors.conflict(spent.map((s) => s.text).join('. '), { code: 'PROMO_QUOTA', programs: spent });
}
