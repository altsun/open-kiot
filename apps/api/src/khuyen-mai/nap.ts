// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 01:09 PM Johnny Chu - Chu Hoàng Anh] L2-KM2 — nạp chương trình khuyến mại đang bật cho một lần báo giá / chốt đơn, kèm số lượt đã dùng của mã giảm giá.
import { createHash } from 'node:crypto';
import { sql } from 'kysely';
import { remainingOf, type CustomerField, type PromoKind, type PromoProgram, type Remaining } from '@open-kiot/retail-kernel';
import type { Tx } from '../ban-hang/nap.js';
import { programsAt } from '../ban-mat-mang/lich-su.js';
import { quotasAt, type Quota } from './luot.js';
import { itemsOf, lotItems, toKernelRule, type OptionsIn, type RuleIn } from './luat.js';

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
    conditions: { minOrderTotal: o.min_order_total ?? '0', orderTypes: o.order_types ?? [], channels: o.channels ?? [], channelKinds: o.channel_kinds ?? [], ...(o.birthday ? { birthday: o.birthday } : {}), memberTiers: o.member_tiers ?? [] },
    scopeSkus: (o.scope_items ?? []).map(skuOf), ...(o.gift_pool ? { giftPool: o.gift_pool } : {}), ...(o.legal_cap_pct === undefined ? {} : { legalCapPct: o.legal_cap_pct }),
    rules: r.rules.map((x) => toKernelRule(x, skuOf)),
  };
}

// [2026-12-28 01:53 AM Johnny Chu - Chu Hoàng Anh] L3-BAN-CHUONG-TRINH — mã băm phần nội dung quyết định tiền và quà (không gồm tên, người sửa); khoá xếp theo chữ cái vì jsonb không giữ thứ tự
const sorted = (v: unknown): unknown => (Array.isArray(v) ? v.map(sorted) : v !== null && typeof v === 'object' ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, x]) => [k, sorted(x)])) : v);
export const programHash = (r: ProgramRow): string => createHash('sha256').update(JSON.stringify(sorted({ kind: r.kind, auto_apply: r.auto_apply, priority: r.priority, start_at: r.start_at?.toISOString() ?? null, end_at: r.end_at?.toISOString() ?? null,
  branches: r.chi_nhanh, allow_stack: r.allow_stack, options: r.options, rules: r.rules }))).digest('hex');

export const mainItemsOf = (p: Pick<ProgramRow, 'rules' | 'options'>): string[] => [...new Set(p.rules.flatMap((r) => (r.type === 'buy_get' ? r.buy.map((b) => b.item_id) : r.type === 'cheapest_free' ? r.items : r.type === 'order_gift' ? p.options.scope_items ?? [] : [])))];

export interface LoadedPrograms {
  /** Bản chương trình đang dùng để tính, chụp vào đơn. */
  versionOf: (programId: string) => { version: number; hash: string };
  /** Có chương trình theo ngày sinh: cần đọc hồ sơ khách. */
  needsBirthday: boolean;
  /** Có ưu đãi hoặc điều kiện theo hạng: cần biết hạng thành viên của khách. */
  needsTier: boolean;
  /** Mặt hàng cần biết lô dự kiến xuất, theo giỏ. */
  lotItems: (cart: readonly string[]) => string[];
  /** Trường khách bắt buộc theo chương trình. */
  required: Map<string, readonly CustomerField[]>;
  /** Phần còn lại của hạn mức số lượng, chỉ có chương trình khai hạn mức. */
  remaining: Map<string, Remaining>;
  /** Hạn mức lượt và số lượt đã dùng (L1-LUOT-KM). */
  quotas: Map<string, Quota[]>;
  programs: (skuOf: (itemId: string) => string) => PromoProgram[];
  /** Mặt hàng làm quà và thành phần của bộ combo: phải nạp thêm vì có thể không nằm trong giỏ. */
  extraItems: string[];
  used: Map<string, { total: number; byCustomer: number }>;
  /** Hàng mua làm phát sinh quà của chương trình; trống = cả đơn. */
  mainItems: (programId: string) => string[];
}

// [2026-12-27 02:49 PM Johnny Chu - Chu Hoàng Anh] L2-KM4 — đơn huỷ hoặc đã trả hết thì trả lại lượt và số lượng (open-ketoan modules/pos/api/promo.ts releaseUses)
export const COUNTED = sql`s.sale_status NOT IN ('voided', 'returned')`;
type PartIn = NonNullable<NonNullable<OptionsIn['limits']>['gift']>;
const partOf = (p: PartIn | undefined) => p && { ...(p.total === undefined ? {} : { total: p.total }), ...(p.per_shop === undefined ? {} : { perShop: p.per_shop }), ...(p.shops ? { shops: p.shops } : {}) };
/** Hạn mức còn lại của từng chương trình ở một cửa hàng. */
export async function remainingAt(tx: Tx, tenantId: string, branch: string, rows: readonly ProgramRow[]): Promise<Map<string, Remaining>> {
  const limited = rows.filter((r) => r.options.limits?.gift || r.options.limits?.discount_qty);
  if (!limited.length) return new Map();
  const used = (await sql<{ program_id: string; gift: boolean; total: string; shop: string }>`
    SELECT k.program_id, k.gift_key <> '' AS gift, sum(k.qty_base)::text AS total, coalesce(sum(k.qty_base) FILTER (WHERE q.chi_nhanh = ${branch}), 0)::text AS shop
      FROM kiot_sale_khuyen_mai k JOIN kiot_sale s ON s.id = k.sale_id AND s.tenant_id = k.tenant_id JOIN kiot_quay q ON q.id = s.quay_id AND q.tenant_id = s.tenant_id
     WHERE k.tenant_id = ${tenantId}::bigint AND k.program_id = ANY(${limited.map((r) => r.id)}::text[]) AND ${COUNTED} GROUP BY 1, 2`.execute(tx)).rows;
  const of = (id: string, gift: boolean) => used.find((u) => u.program_id === id && u.gift === gift) ?? { total: '0', shop: '0' };
  return new Map(limited.map((r) => [r.id, { gift: remainingOf(partOf(r.options.limits!.gift), branch, of(r.id, true)), discountQty: remainingOf(partOf(r.options.limits!.discount_qty), branch, of(r.id, false)) }]));
}

/** Mã giảm giá chỉ nạp khi được nhập. `lock`: khoá dòng chương trình của mã, và chương trình có hạn mức đang chọn, trước khi đếm; hai quầy cùng dùng phần cuối thì một nơi được. */
export async function loadPrograms(tx: Tx, tenantId: string, at: Date, branch: string, coupons: readonly string[], selected: readonly string[], customer: string | undefined, lock: boolean, /** P-OFF: lấy nội dung chương trình như ở giờ `at`. */ past = false): Promise<LoadedPrograms> {
  const codes = coupons.map((c) => c.trim()).filter(Boolean);
  if (lock && codes.length + selected.length) await sql`SELECT 1 FROM kiot_khuyen_mai p WHERE tenant_id = ${tenantId}::bigint AND archived_at IS NULL
    AND (code = ANY(${codes}::text[]) OR (options ? 'limits' AND EXISTS (SELECT 1 FROM unnest(${selected}::text[]) k WHERE strpos(k, p.id) > 0))) ORDER BY id FOR UPDATE`.execute(tx);
  const { rows } = await sql<ProgramRow>`SELECT ${PROGRAM_COLS} FROM ${past ? programsAt(tenantId, at) : sql`kiot_khuyen_mai`} p
    WHERE tenant_id = ${tenantId}::bigint AND active AND archived_at IS NULL AND (start_at IS NULL OR start_at <= ${at}) AND (end_at IS NULL OR end_at >= ${at})
      AND ((auto_apply AND kind NOT IN ('voucher', 'member_tier')) OR code = ANY(${codes}::text[])) ORDER BY id`.execute(tx);
  const limited = rows.filter((r) => r.kind === 'voucher').map((r) => r.id);
  const used = !limited.length ? [] : (await sql<{ program_id: string; total: number; mine: number }>`
    SELECT k.program_id, count(DISTINCT k.sale_id)::int AS total, (count(DISTINCT k.sale_id) FILTER (WHERE s.partner_code = ${customer ?? ''}))::int AS mine
      FROM kiot_sale_khuyen_mai k JOIN kiot_sale s ON s.id = k.sale_id AND s.tenant_id = k.tenant_id
     WHERE k.tenant_id = ${tenantId}::bigint AND k.program_id = ANY(${limited}::text[]) AND ${COUNTED} GROUP BY k.program_id`.execute(tx)).rows;
  const byId = new Map(rows.map((r) => [r.id, r]));
  return {
    versionOf: (id) => { const r = byId.get(id)!; return { version: r.version, hash: programHash(r) }; },
    needsBirthday: rows.some((r) => r.options.birthday !== undefined),
    needsTier: rows.some((r) => r.kind === 'member_tier' || (r.options.member_tiers?.length ?? 0) > 0),
    lotItems: (cart) => { const l = rows.map((r) => lotItems(r.rules)); return [...new Set(l.some((x) => x.all) ? cart : l.flatMap((x) => x.items))]; },
    required: new Map(rows.map((r) => [r.id, r.options.require_customer ?? []])),
    remaining: await remainingAt(tx, tenantId, branch, rows),
    quotas: await quotasAt(tx, tenantId, branch, customer, rows),
    programs: (skuOf) => rows.map((r) => toKernel(r, skuOf)),
    extraItems: [...new Set(rows.flatMap((r) => { const i = itemsOf(r.rules); return [...i.gifts, ...i.bundles]; }))],
    used: new Map(used.map((u) => [u.program_id, { total: u.total, byCustomer: u.mine }])),
    // [2026-12-27 02:20 PM Johnny Chu - Chu Hoàng Anh] L2-TQ — quà theo tổng đơn của chương trình có phạm vi mã: hàng mua là các mã trong phạm vi (POS-RULE-121)
    mainItems: (id) => { const p = byId.get(id); return p ? mainItemsOf(p) : []; },
  };
}
