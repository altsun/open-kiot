// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 01:09 PM Johnny Chu - Chu Hoàng Anh] L2-KM2 — nạp chương trình khuyến mại đang bật cho một lần báo giá / chốt đơn, kèm số lượt đã dùng của mã giảm giá.
import { sql } from 'kysely';
import type { PromoKind, PromoProgram } from '@open-kiot/retail-kernel';
import type { Tx } from '../ban-hang/nap.js';
import { itemsOf, toKernelRule, type OptionsIn, type RuleIn } from './luat.js';

export interface ProgramRow {
  id: string; code: string; name: string; kind: PromoKind; active: boolean; auto_apply: boolean; priority: number; start_at: Date | null; end_at: Date | null;
  chi_nhanh: string[]; allow_stack: boolean; options: OptionsIn; rules: RuleIn[]; version: number; archived_at: Date | null; updated_by: string; updated_at: Date;
}
export const PROGRAM_COLS = sql`id, code, name, kind, active, auto_apply, priority, start_at, end_at, chi_nhanh, allow_stack, options, rules, version, archived_at, updated_by, updated_at`;

export function toKernel(r: ProgramRow, skuOf: (itemId: string) => string): PromoProgram {
  const o = r.options;
  return {
    id: r.id, code: r.code, name: r.name, kind: r.kind, active: r.active, autoApply: r.auto_apply, priority: r.priority, startAt: r.start_at?.getTime() ?? null, endAt: r.end_at?.getTime() ?? null,
    branches: r.chi_nhanh, allowStack: r.allow_stack,
    schedule: { weekdays: o.weekdays ?? [], timeStart: o.time_start ?? '', timeEnd: o.time_end ?? '' },
    ...(o.min_order_total === undefined ? {} : { conditions: { minOrderTotal: o.min_order_total } }),
    scopeSkus: (o.scope_items ?? []).map(skuOf), ...(o.gift_pool ? { giftPool: o.gift_pool } : {}), ...(o.legal_cap_pct === undefined ? {} : { legalCapPct: o.legal_cap_pct }),
    rules: r.rules.map((x) => toKernelRule(x, skuOf)),
  };
}

export interface LoadedPrograms {
  programs: (skuOf: (itemId: string) => string) => PromoProgram[];
  /** Mặt hàng làm quà và thành phần của bộ combo: phải nạp thêm vì có thể không nằm trong giỏ. */
  extraItems: string[];
  used: Map<string, { total: number; byCustomer: number }>;
  /** Hàng mua làm phát sinh quà của chương trình; trống = cả đơn. */
  mainItems: (programId: string) => string[];
}

/** Mã giảm giá chỉ nạp khi được nhập. `lock`: khoá dòng chương trình của mã trước khi đếm lượt, hai quầy cùng dùng lượt cuối thì một nơi được. */
export async function loadPrograms(tx: Tx, tenantId: string, at: Date, coupons: readonly string[], customer: string | undefined, lock: boolean): Promise<LoadedPrograms> {
  const codes = coupons.map((c) => c.trim()).filter(Boolean);
  if (lock && codes.length) await sql`SELECT 1 FROM kiot_khuyen_mai WHERE tenant_id = ${tenantId}::bigint AND code = ANY(${codes}::text[]) AND archived_at IS NULL ORDER BY id FOR UPDATE`.execute(tx);
  const { rows } = await sql<ProgramRow>`SELECT ${PROGRAM_COLS} FROM kiot_khuyen_mai
    WHERE tenant_id = ${tenantId}::bigint AND active AND archived_at IS NULL AND (start_at IS NULL OR start_at <= ${at}) AND (end_at IS NULL OR end_at >= ${at})
      AND ((auto_apply AND kind <> 'voucher') OR code = ANY(${codes}::text[])) ORDER BY id`.execute(tx);
  const limited = rows.filter((r) => r.kind === 'voucher').map((r) => r.id);
  const used = !limited.length ? [] : (await sql<{ program_id: string; total: number; mine: number }>`
    SELECT k.program_id, count(DISTINCT k.sale_id)::int AS total, (count(DISTINCT k.sale_id) FILTER (WHERE s.partner_code = ${customer ?? ''}))::int AS mine
      FROM kiot_sale_khuyen_mai k JOIN kiot_sale s ON s.id = k.sale_id AND s.tenant_id = k.tenant_id
     WHERE k.tenant_id = ${tenantId}::bigint AND k.program_id = ANY(${limited}::text[]) AND s.sale_status <> 'voided' GROUP BY k.program_id`.execute(tx)).rows;
  const byId = new Map(rows.map((r) => [r.id, r]));
  return {
    programs: (skuOf) => rows.map((r) => toKernel(r, skuOf)),
    extraItems: [...new Set(rows.flatMap((r) => { const i = itemsOf(r.rules); return [...i.gifts, ...i.bundles]; }))],
    used: new Map(used.map((u) => [u.program_id, { total: u.total, byCustomer: u.mine }])),
    // [2026-12-27 02:20 PM Johnny Chu - Chu Hoàng Anh] L2-TQ — quà theo tổng đơn của chương trình có phạm vi mã: hàng mua là các mã trong phạm vi (POS-RULE-121)
    mainItems: (id) => [...new Set((byId.get(id)?.rules ?? []).flatMap((r) => (r.type === 'buy_get' ? r.buy.map((b) => b.item_id) : r.type === 'cheapest_free' ? r.items : r.type === 'order_gift' ? byId.get(id)!.options.scope_items ?? [] : [])))],
  };
}
