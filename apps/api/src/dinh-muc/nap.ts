// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 12:41 PM Johnny Chu - Chu Hoàng Anh] L4-DINH-MUC — nạp định mức tồn: kho bán của chi nhánh, tốc độ bán, dòng gợi ý, phiếu đăng ký.
//   Bán = chuyển động lý do sale của đơn không bị huỷ, theo ngày giờ Việt Nam (open-pos class-tgs-pos-stock-max-sell-speed.php: chỉ phiếu xuất bán chưa xoá, không trừ hàng trả).
import { sql } from 'kysely';
import { Errors } from '@bizcity/platform/core/errors';
import { avgPerDay, DEFAULT_WINDOW_DAYS, MAX_STATUS_LABEL, suggestMax, type MaxStatus } from '@open-kiot/retail-kernel';
import type { Tx } from '../ban-hang/nap.js';
import { assertSide, qty } from '../chuyen-kho/nap.js';
import { fundBranch } from '../quy/nap.js';

/** Kho bán của từng chi nhánh = kho của quầy lập đầu tiên (open-pos: định mức gắn kho bán, kho quà không có). */
export async function khoBan(tx: Tx, t: string): Promise<Map<string, string>> {
  const { rows } = await sql<{ cn: string; kho: string }>`SELECT DISTINCT ON (chi_nhanh) chi_nhanh AS cn, kho FROM kiot_quay WHERE tenant_id = ${t}::bigint AND kho <> '' ORDER BY chi_nhanh, id`.execute(tx);
  return new Map(rows.map((r) => [r.cn, r.kho]));
}
/** Chi nhánh làm việc: bỏ trống thì lấy chi nhánh duy nhất của người gọi, hoặc của cửa hàng. */
export async function chiNhanh(tx: Tx, t: string, scope: readonly string[] | null, cn: string | undefined): Promise<string> {
  const r = await fundBranch(tx, t, cn ?? (scope?.length === 1 ? scope[0] : undefined));
  assertSide(scope, { branch: r, kho: '' });
  return r;
}
export async function khoBanCua(tx: Tx, t: string, cn: string): Promise<string> {
  const kho = (await khoBan(tx, t)).get(cn);
  if (!kho) throw Errors.notFound(`kho bán của chi nhánh ${cn}`);
  return kho;
}

const NGAY = sql`(m.created_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date`, HOM_NAY = sql`(now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date`;
/** Bán theo mặt hàng × ngày trong `window` ngày gần nhất, tính cả hôm nay. */
const BAN = (t: string, kho: string, window: number) => sql`
  SELECT m.item_id, ${NGAY} AS ngay, sum(-m.qty_base) AS q FROM kiot_stock_move m
    JOIN kiot_sale s ON s.tenant_id = m.tenant_id AND s.doc_ref = m.source_doc_ref AND s.voided_at IS NULL
   WHERE m.tenant_id = ${t}::bigint AND m.kho = ${kho} AND m.reason = 'sale' AND ${NGAY} > ${HOM_NAY} - ${window}::int GROUP BY 1, 2`;

export interface GoiY { item_id: string; sku: string; name: string; unit: string; current_max: string | null; on_hand: string; total: string; days_with_sales: number; avg_per_day: string; window_days: number; suggested_max: string }
/** Dòng gợi ý: mã có định mức, có bán hoặc còn tồn; có `q` thì mọi mã khớp; có `ids` hoặc `codes` (mã hàng) thì đúng các mã đó. Bán nhiều đứng trước. */
export async function goiY(tx: Tx, t: string, kho: string, o: { window?: number; q?: string; ids?: readonly string[]; codes?: readonly string[] } = {}): Promise<GoiY[]> {
  const w = o.window ?? DEFAULT_WINDOW_DAYS, q = o.q ?? '', p = `%${q.replace(/[\\%_]/g, '\\$&')}%`, ids = o.ids ? [...o.ids] : null, codes = o.codes ? o.codes.map((c) => c.toUpperCase()) : null;
  const { rows } = await sql<{ item_id: string; sku: string; name: string; unit: string; max: string | null; ton: string; total: string; days: number }>`
    WITH ban AS (SELECT item_id, sum(q) AS total, count(*)::int AS days FROM (${BAN(t, kho, w)}) b GROUP BY 1)
    SELECT i.id AS item_id, i.code AS sku, i.name, i.uom AS unit, d.max_qty::text AS max, coalesce(b.qty_base, 0)::text AS ton, coalesce(ban.total, 0)::text AS total, coalesce(ban.days, 0) AS days
      FROM cc_items i LEFT JOIN ban ON ban.item_id = i.id
      LEFT JOIN kiot_dinh_muc d ON d.tenant_id = i.tenant_id AND d.item_id = i.id AND d.kho = ${kho}
      LEFT JOIN kiot_stock_balance b ON b.tenant_id = i.tenant_id AND b.item_id = i.id AND b.kho = ${kho}
     WHERE i.tenant_id = ${t}::bigint AND i.status <> 'retired' AND CASE WHEN ${ids}::text[] IS NOT NULL THEN i.id = ANY(${ids}::text[])
           WHEN ${codes}::text[] IS NOT NULL THEN upper(i.code) = ANY(${codes}::text[])
           WHEN ${q} <> '' THEN i.code ILIKE ${p} OR i.name ILIKE ${p} OR EXISTS (SELECT 1 FROM cc_item_codes c WHERE c.tenant_id = i.tenant_id AND c.item_id = i.id AND c.kind IN ('barcode', 'alias') AND c.valid_to IS NULL AND c.code ILIKE ${p})
           ELSE d.item_id IS NOT NULL OR ban.item_id IS NOT NULL OR coalesce(b.qty_base, 0) <> 0 END
     ORDER BY coalesce(ban.total, 0) DESC, i.name, i.id LIMIT ${q && !ids && !codes ? 50 : 5000}`.execute(tx);
  return rows.map((r) => ({ item_id: r.item_id, sku: r.sku, name: r.name, unit: r.unit, current_max: r.max === null ? null : qty(r.max), on_hand: qty(r.ton), total: qty(r.total), days_with_sales: r.days,
    avg_per_day: avgPerDay(r.total, w), window_days: w, suggested_max: suggestMax(r.total, w) }));
}
/** Bán từng ngày của một mã, đủ mọi ngày trong kỳ, cũ → mới. */
export async function banTheoNgay(tx: Tx, t: string, kho: string, item: string, window: number): Promise<{ date: string; qty: string }[]> {
  const { rows } = await sql<{ date: string; qty: string }>`SELECT to_char(g::date, 'YYYY-MM-DD') AS date, coalesce(b.q, 0)::text AS qty
      FROM generate_series(${HOM_NAY} - ${window - 1}::int, ${HOM_NAY}, interval '1 day') g
      LEFT JOIN (${BAN(t, kho, window)}) b ON b.ngay = g::date AND b.item_id = ${item} ORDER BY 1`.execute(tx);
  return rows.map((r) => ({ date: r.date, qty: qty(r.qty) }));
}

export type Loai = 'existing' | 'new_item';
export interface O { chi_nhanh: string; kho: string; proposed_max: string; final_max: string | null; applied: boolean }
export interface DongPhieu { line_key: string; item_id: string | null; sku: string; name: string; unit: string; pack: string | null; ncc_sku: string; note: string; current_max: string | null; avg_per_day: string | null; suggested_max: string | null; cells: O[] }
export interface PhieuDM { id: string; doc_ref: string; doc_no: string; version: number; kind: Loai; chi_nhanh: string; status: MaxStatus; title: string; note: string; review_note: string; created_by: string; created_at: Date; approved_by: string | null; approved_at: Date | null; lines: DongPhieu[] }

const so = (s: string | null) => (s === null ? null : qty(s));
export async function loadPhieuDM(tx: Tx, t: string, ref: string, lock = false): Promise<PhieuDM> {
  const h = (await sql<Omit<PhieuDM, 'lines'>>`SELECT id::text, doc_ref, doc_no, version, kind, chi_nhanh, status, title, note, review_note, created_by, created_at, approved_by, approved_at
    FROM kiot_dinh_muc_phieu WHERE tenant_id = ${t}::bigint AND doc_ref = ${ref} ${lock ? sql`FOR UPDATE` : sql``}`.execute(tx)).rows[0];
  if (!h) throw Errors.notFound(`phiếu đăng ký định mức ${ref}`);
  const d = await sql<Omit<DongPhieu, 'cells'>>`SELECT line_key, item_id, sku, name, unit, pack::text, ncc_sku, note, current_max::text, avg_per_day::text, suggested_max::text
    FROM kiot_dinh_muc_dong WHERE tenant_id = ${t}::bigint AND phieu_id = ${h.id}::bigint ORDER BY pos`.execute(tx);
  const o = await sql<O & { line_key: string }>`SELECT line_key, chi_nhanh, kho, proposed_max::text, final_max::text, applied_at IS NOT NULL AS applied
    FROM kiot_dinh_muc_o WHERE tenant_id = ${t}::bigint AND phieu_id = ${h.id}::bigint ORDER BY chi_nhanh`.execute(tx);
  return { ...h, lines: d.rows.map((l) => ({ ...l, pack: so(l.pack), current_max: so(l.current_max), avg_per_day: so(l.avg_per_day), suggested_max: so(l.suggested_max),
    cells: o.rows.filter((x) => x.line_key === l.line_key).map(({ line_key: _k, ...x }) => ({ ...x, proposed_max: qty(x.proposed_max), final_max: so(x.final_max) })) })) };
}

/** Người bị giới hạn chi nhánh chỉ thấy phiếu do chi nhánh mình lập, hoặc phiếu có ô của chi nhánh mình (và chỉ thấy ô đó). */
export function xemPhieuDM(p: PhieuDM, scope: readonly string[] | null) {
  const lam = (cn: string) => scope === null || cn === '' || scope.includes(cn), { id: _i, lines: goc, ...h } = p;
  if (!lam(p.chi_nhanh) && !goc.some((l) => l.cells.some((o) => lam(o.chi_nhanh)))) throw Errors.forbidden('Phiếu của chi nhánh khác (BRANCH_OUT_OF_SCOPE)');
  const lines = goc.map((l) => ({ ...l, cells: l.cells.filter((o) => lam(o.chi_nhanh)) }));
  return { ...h, created_at: p.created_at.toISOString(), approved_at: p.approved_at?.toISOString() ?? null, status_label: MAX_STATUS_LABEL[p.status], lines, unlinked: goc.filter((l) => !l.item_id).length,
    pending_apply: p.status === 'approved' ? goc.filter((l) => l.cells.some((o) => !o.applied)).length : 0 };
}
