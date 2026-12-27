// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 08:03 PM Johnny Chu - Chu Hoàng Anh] L4-BCB-1 — đọc sổ bán cho các báo cáo bán hàng của một chi nhánh: dòng bán và dòng trả, phiếu, khoản thu. Chỉ đọc, không có giá vốn. Đơn chờ tiền và đơn đã huỷ không tính; ngày = ngày kinh doanh.
import { sql, type RawBuilder } from 'kysely';
import type { ItemGroup } from '@open-kiot/retail-kernel';
import { collectedOf } from '../ban-hang/cong-no.js';
import { Z_COLS } from '../ban-hang/bill-z.js';
import type { Tx } from '../ban-hang/nap.js';

export type Loai = 'sale' | 'return' | 'all';
export interface Loc { t: string; cn: string; from: string; to: string }
/** Chuỗi người dùng gõ ⇒ mẫu ILIKE "chứa", ký tự đại diện coi là chữ thường. */
export const like = (q: string) => `%${q.replace(/[\\%_]/g, '\\$&')}%`;
const quayCua = (l: Loc, cot: string) => sql`${sql.ref(cot)} IN (SELECT q.id FROM kiot_quay q WHERE q.tenant_id = ${l.t}::bigint AND q.chi_nhanh = ${l.cn})`;
export const donTinh = (l: Loc) => sql`s.tenant_id = ${l.t}::bigint AND ${quayCua(l, 's.quay_id')} AND s.business_date BETWEEN ${l.from}::date AND ${l.to}::date AND s.sale_status NOT IN ('awaiting_payment', 'voided')`;
export const traTinh = (l: Loc) => sql`r.tenant_id = ${l.t}::bigint AND ${quayCua(l, 'r.quay_id')} AND r.business_date BETWEEN ${l.from}::date AND ${l.to}::date`;
const cnCua = (quay: string) => sql`(SELECT q.chi_nhanh FROM kiot_quay q WHERE q.id = ${sql.ref(quay)})`;
/** Hình thức đã trả của đơn theo thứ tự thu, rồi phần đối trừ đổi hàng và phần ghi nợ. */
const TRA_BANG = sql`(coalesce((SELECT array_agg(p.method_code ORDER BY p.id, p.n) FROM kiot_sale_payment_hl p WHERE p.tenant_id = s.tenant_id AND p.sale_id = s.id), '{}')
  || CASE WHEN s.offset_total > 0 THEN ARRAY['offset'] ELSE '{}' END || CASE WHEN s.debt_total > 0 THEN ARRAY['debt'] ELSE '{}' END)`;

/** Bảng `x`: một dòng một mặt hàng của phiếu bán và phiếu trả. Số lượng và tiền của dòng trả là số dương, dấu ở cột tinh_dau. */
export function dong(l: Loc, f: { kind: Loai; q?: string; groups?: readonly string[] | null }): RawBuilder<unknown> {
  const p = f.q ? like(f.q) : null;
  return sql`x AS (SELECT d.*, i.uom AS base_unit, coalesce(g.code, '') AS group_code, CASE WHEN d.is_return THEN -1 ELSE 1 END AS tinh_dau FROM (
      SELECT false AS is_return, s.doc_ref AS sale_id, s.doc_ref, CASE WHEN l.bill_z THEN s.sale_no || 'Z' ELSE s.sale_no END AS doc, s.business_date, s.created_at, s.created_by, s.created_by_name, l.id AS lid, l.line_key, l.item_id, l.sku, l.name,
             l.unit, l.unit_qty, l.qty_base, l.unit_price_gross AS price, l.discount_gross AS discount, l.gross, l.tax, s.partner_code, s.partner_name, s.partner_phone, ${TRA_BANG} AS methods, s.source_name, l.manual_reason AS note, ${l.cn}::text AS sale_branch
        FROM kiot_sale s JOIN LATERAL (SELECT l.id, l.line_key, l.item_id, l.sku, l.name, l.unit, l.unit_qty, l.qty_base, l.unit_price_gross, l.discount_gross, l.gross, l.tax, l.manual_reason, ${Z_COLS} FROM kiot_sale_line l WHERE l.tenant_id = s.tenant_id AND l.sale_id = s.id) l ON true
       WHERE ${f.kind !== 'return'} AND ${donTinh(l)}
      UNION ALL
      SELECT true, s.doc_ref, r.doc_ref, r.return_no, r.business_date, r.created_at, r.created_by, r.created_by_name, n.id, n.line_key, n.item_id, l.sku, l.name,
             l.unit, n.unit_qty, n.qty_base, CASE WHEN n.unit_qty = 0 THEN 0 ELSE round(n.gross / n.unit_qty) END, 0, n.gross, n.tax, s.partner_code, s.partner_name, s.partner_phone, ARRAY[r.refund_method], '', r.reason, ${cnCua('s.quay_id')}
        FROM kiot_return r JOIN kiot_return_line n ON n.tenant_id = r.tenant_id AND n.return_id = r.id JOIN kiot_sale s ON s.tenant_id = r.tenant_id AND s.id = r.sale_id
             JOIN kiot_sale_line l ON l.tenant_id = n.tenant_id AND l.sale_id = r.sale_id AND l.line_key = n.line_key
       WHERE ${f.kind !== 'sale'} AND ${traTinh(l)}) d
      JOIN cc_items i ON i.tenant_id = ${l.t}::bigint AND i.id = d.item_id LEFT JOIN cc_categories g ON g.tenant_id = i.tenant_id AND g.id = i.category_id
     WHERE (${p}::text IS NULL OR d.doc ILIKE ${p} OR d.sku ILIKE ${p} OR d.name ILIKE ${p} OR d.partner_name ILIKE ${p} OR d.partner_phone ILIKE ${p})
       AND (${f.groups ? [...f.groups] : null}::text[] IS NULL OR g.code = ANY(${f.groups ? [...f.groups] : null}::text[])))`;
}

export interface DongBan { key: string; is_return: boolean; sale_id: string; doc_ref: string; doc: string; business_date: string; created_at: Date; created_by: string; created_by_name: string; line_key: string; sku: string; name: string; group_code: string; unit: string; unit_qty: string; qty_base: string; base_unit: string; price: string; discount: string; gross: string; revenue: string; tax: string; partner_code: string; partner_name: string; partner_phone: string; methods: string[]; source_name: string; note: string; sale_branch: string }
export async function dongBan(tx: Tx, l: Loc, f: { kind: Loai; q: string; page: number; size: number }) {
  const d = dong(l, f), tong = (await sql<{ n: number; gross: string; revenue: string; discount: string; tax: string }>`WITH ${d} SELECT count(*)::int AS n, coalesce(sum(gross), 0)::text AS gross, coalesce(sum(gross * tinh_dau), 0)::text AS revenue, coalesce(sum(discount), 0)::text AS discount, coalesce(sum(tax), 0)::text AS tax FROM x`.execute(tx)).rows[0]!;
  const { rows } = await sql<DongBan>`WITH ${d} SELECT x.doc_ref || ':' || x.line_key AS key, x.is_return, x.sale_id, x.doc_ref, x.doc, to_char(x.business_date, 'YYYY-MM-DD') AS business_date, x.created_at, x.created_by, x.created_by_name, x.line_key, x.sku, x.name, x.group_code,
      x.unit, x.unit_qty::text, x.qty_base::text, x.base_unit, x.price::text, x.discount::text, x.gross::text, (x.gross * x.tinh_dau)::text AS revenue, x.tax::text, x.partner_code, x.partner_name, x.partner_phone, x.methods, x.source_name, x.note, x.sale_branch
    FROM x ORDER BY x.business_date, x.created_at, x.doc_ref, x.lid LIMIT ${f.size} OFFSET ${(f.page - 1) * f.size}`.execute(tx);
  return { tong, rows };
}
export interface LoDong { doc_ref: string; line_key: string; lot_no: string; exp_date: string | null; qty: string }
/** Số lô, hạn dùng của các dòng, theo hạn gần trước. */
export const loCuaDong = async (tx: Tx, t: string, refs: readonly string[]): Promise<LoDong[]> => (await sql<LoDong>`
    SELECT m.source_doc_ref AS doc_ref, m.source_line_key AS line_key, o.lot_no, to_char(o.exp_date, 'YYYY-MM-DD') AS exp_date, abs(sum(x.qty_base))::text AS qty
      FROM kiot_stock_move m JOIN kiot_lot_move x ON x.tenant_id = m.tenant_id AND x.move_id = m.id JOIN kiot_lot o ON o.tenant_id = x.tenant_id AND o.id = x.lot_id
     WHERE m.tenant_id = ${t}::bigint AND m.source_doc_ref = ANY(${[...refs]}::text[]) GROUP BY 1, 2, o.id, o.lot_no, o.exp_date HAVING sum(x.qty_base) <> 0 ORDER BY o.exp_date NULLS LAST, o.lot_no`.execute(tx)).rows;
/** Cây nhóm hàng, gồm nhóm đã lưu trữ để đơn cũ còn tên nhóm. */
export const nhomHang = async (tx: Tx, t: string): Promise<(ItemGroup & { on: boolean })[]> => (await sql<ItemGroup & { on: boolean }>`
    SELECT g.code, g.name, p.code AS parent, g.archived_at IS NULL AS on FROM cc_categories g LEFT JOIN cc_categories p ON p.tenant_id = g.tenant_id AND p.id = g.parent_id
     WHERE g.tenant_id = ${t}::bigint AND g.kind = 'group' ORDER BY g.code`.execute(tx)).rows;

export const theoMa = async (tx: Tx, l: Loc, groups: readonly string[] | null) => (await sql<{ sku: string; name: string; group_code: string; qty: string; revenue: string }>`
    WITH ${dong(l, { kind: 'all', groups })} SELECT sku, max(name) AS name, max(group_code) AS group_code, sum(qty_base * tinh_dau)::text AS qty, sum(gross * tinh_dau)::text AS revenue FROM x GROUP BY sku ORDER BY sku`.execute(tx)).rows;
export const theoNgay = async (tx: Tx, l: Loc, groups: readonly string[] | null) => (await sql<{ date: string; qty: string; revenue: string }>`
    WITH ${dong(l, { kind: 'all', groups })} SELECT to_char(business_date, 'YYYY-MM-DD') AS date, sum(qty_base * tinh_dau)::text AS qty, sum(gross * tinh_dau)::text AS revenue FROM x GROUP BY 1 ORDER BY 1`.execute(tx)).rows;

export interface Phieu { key: string; is_return: boolean; sale_id: string; doc: string; business_date: string; created_at: Date; created_by: string; created_by_name: string; total: string; paid: string; debt: string; methods: string[]; partner_code: string; partner_name: string; partner_phone: string; source_name: string; note: string; manual_gift: boolean; sale_branch: string }
/** Một dòng một phiếu. Còn nợ = nợ lúc bán trừ phần đã thu; phiếu trả đã hoàn hết nên không còn nợ. */
export async function phieu(tx: Tx, l: Loc, f: { kind: Loai; q: string; page: number; size: number }) {
  const p = f.q ? like(f.q) : null, quaTay = sql`EXISTS (SELECT 1 FROM kiot_sale_line g WHERE g.tenant_id = s.tenant_id AND g.sale_id = s.id AND g.is_gift AND g.reward_key = ''
    AND NOT EXISTS (SELECT 1 FROM kiot_sale_khuyen_mai k WHERE k.tenant_id = g.tenant_id AND k.sale_id = g.sale_id AND k.line_key = g.line_key AND k.gift_key <> ''))`;
  const d = sql`d AS (SELECT * FROM (
      SELECT false AS is_return, s.doc_ref AS sale_id, s.doc_ref AS key, s.sale_no AS doc, s.business_date, s.created_at, s.created_by, s.created_by_name, s.total, s.total - (s.debt_total - ${collectedOf('s')}) AS paid, s.debt_total - ${collectedOf('s')} AS debt,
             ${TRA_BANG} AS methods, s.partner_code, s.partner_name, s.partner_phone, s.source_name, s.note, ${quaTay} AS manual_gift, ${l.cn}::text AS sale_branch, s.id AS so
        FROM kiot_sale s WHERE ${f.kind !== 'return'} AND ${donTinh(l)}
      UNION ALL
      SELECT true, s.doc_ref, r.doc_ref, r.return_no, r.business_date, r.created_at, r.created_by, r.created_by_name, -r.total, r.total, 0, ARRAY[r.refund_method], s.partner_code, s.partner_name, s.partner_phone, '', r.reason, false, ${cnCua('s.quay_id')}, r.id
        FROM kiot_return r JOIN kiot_sale s ON s.tenant_id = r.tenant_id AND s.id = r.sale_id WHERE ${f.kind !== 'sale'} AND ${traTinh(l)}) u
     WHERE ${p}::text IS NULL OR doc ILIKE ${p} OR partner_name ILIKE ${p} OR partner_phone ILIKE ${p})`;
  const tong = (await sql<{ n: number; total: string; paid: string; debt: string }>`WITH ${d} SELECT count(*)::int AS n, coalesce(sum(total), 0)::text AS total, coalesce(sum(paid), 0)::text AS paid, coalesce(sum(debt), 0)::text AS debt FROM d`.execute(tx)).rows[0]!;
  const { rows } = await sql<Phieu>`WITH ${d} SELECT key, is_return, sale_id, doc, to_char(d.business_date, 'YYYY-MM-DD') AS business_date, created_at, created_by, created_by_name, d.total::text, d.paid::text, d.debt::text, methods, partner_code, partner_name, partner_phone, source_name, note, manual_gift, sale_branch
    FROM d ORDER BY d.business_date, d.created_at, d.is_return, d.so LIMIT ${f.size} OFFSET ${(f.page - 1) * f.size}`.execute(tx);
  return { tong, rows };
}
