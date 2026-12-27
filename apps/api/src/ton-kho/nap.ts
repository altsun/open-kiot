// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 12:19 PM Johnny Chu - Chu Hoàng Anh] L4-TON — đọc sổ kho cho báo cáo: phạm vi kho, tồn hiện tại, hàng đang về, tổng chuyển động theo kỳ, dòng thẻ kho. Chỉ đọc, chỉ số lượng và giá bán, không giá vốn.
//   Phạm vi = một kho (kho tổng chỉ người không bị giới hạn chi nhánh) hoặc mọi kho có quầy của chi nhánh. Ngày theo giờ Việt Nam.
import { sql } from 'kysely';
import { Errors } from '@bizcity/platform/core/errors';
import type { MoveSum } from '@open-kiot/retail-kernel';
import type { Tx } from '../ban-hang/nap.js';
import { assertSide, loadDau, qty } from '../chuyen-kho/nap.js';
import { fundBranch } from '../quy/nap.js';

export interface PhamVi { t: string; khos: string[] }
export async function phamVi(tx: Tx, t: string, scope: readonly string[] | null, i: { kho?: string | undefined; chi_nhanh?: string | undefined }): Promise<PhamVi> {
  if (i.kho) {
    assertSide(scope, await loadDau(tx, t, i.kho, i.chi_nhanh, 'Kho'));
    return { t, khos: [i.kho] };
  }
  const cn = await fundBranch(tx, t, i.chi_nhanh);
  assertSide(scope, { branch: cn, kho: '' });
  const { rows } = await sql<{ kho: string }>`SELECT kho FROM kiot_quay WHERE tenant_id = ${t}::bigint AND chi_nhanh = ${cn} AND kho <> '' GROUP BY kho ORDER BY min(id)`.execute(tx);
  return { t, khos: rows.map((r) => r.kho) };
}

/** Số tồn khác 0, hàng đang đi tới, và mã có định mức > 0 dù đã hết hàng (open-pos khoKetoan.ts:74) của từng kho. */
// [2026-12-27 12:43 PM Johnny Chu - Chu Hoàng Anh] L4-DINH-MUC — thêm định mức tồn vào báo cáo
export async function tonHienTai(tx: Tx, v: PhamVi) {
  const { rows } = await sql<{ kho: string; item_id: string; qty: string; di_duong: string; max: string | null }>`
    WITH di AS (SELECT c.to_kho AS kho, d.item_id, sum(d.qty_base - coalesce((SELECT sum(n.qty_base) FROM kiot_chuyen_kho_nhan n
                    WHERE n.tenant_id = d.tenant_id AND n.transfer_id = d.transfer_id AND n.line_key = d.line_key AND n.cancelled_at IS NULL), 0)) AS q
                  FROM kiot_chuyen_kho c JOIN kiot_chuyen_kho_dong d ON d.tenant_id = c.tenant_id AND d.transfer_id = c.id
                 WHERE c.tenant_id = ${v.t}::bigint AND c.status IN ('shipped', 'receiving') AND c.to_kho = ANY(${v.khos}::text[]) GROUP BY 1, 2),
         ton AS (SELECT kho, item_id, qty_base FROM kiot_stock_balance WHERE tenant_id = ${v.t}::bigint AND kho = ANY(${v.khos}::text[]) AND qty_base <> 0),
         dm AS (SELECT kho, item_id, max_qty FROM kiot_dinh_muc WHERE tenant_id = ${v.t}::bigint AND kho = ANY(${v.khos}::text[]))
    SELECT kho, item_id, coalesce(ton.qty_base, 0)::text AS qty, coalesce(di.q, 0)::text AS di_duong, dm.max_qty::text AS max
      FROM ton FULL JOIN di USING (kho, item_id) FULL JOIN dm USING (kho, item_id)
     WHERE coalesce(ton.qty_base, 0) <> 0 OR coalesce(di.q, 0) <> 0 OR coalesce(dm.max_qty, 0) > 0`.execute(tx);
  return rows.map((r) => ({ ...r, qty: qty(r.qty), di_duong: qty(r.di_duong), max: r.max === null ? null : qty(r.max) }));
}

const NGAY = sql`(m.created_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date`;
/** Tổng chuyển động tới hết kỳ, theo kho × mặt hàng × lý do. */
export async function tongTheoKy(tx: Tx, v: PhamVi, from: string, to: string, item: string | null = null): Promise<Map<string, MoveSum[]>> {
  const { rows } = await sql<MoveSum & { kho: string; item_id: string }>`
    SELECT m.kho, m.item_id, m.reason, coalesce(sum(m.qty_base) FILTER (WHERE ${NGAY} < ${from}::date), 0)::text AS before,
           coalesce(sum(m.qty_base) FILTER (WHERE ${NGAY} >= ${from}::date), 0)::text AS period, (count(*) FILTER (WHERE ${NGAY} >= ${from}::date))::int AS times
      FROM kiot_stock_move m WHERE m.tenant_id = ${v.t}::bigint AND m.kho = ANY(${v.khos}::text[]) AND (${item}::text IS NULL OR m.item_id = ${item}) AND ${NGAY} <= ${to}::date GROUP BY 1, 2, 3`.execute(tx);
  const out = new Map<string, MoveSum[]>();
  for (const r of rows) out.set(`${r.kho}|${r.item_id}`, [...(out.get(`${r.kho}|${r.item_id}`) ?? []), r]);
  return out;
}

export interface DongThe { ngay: string; kho: string; reason: string; doc_ref: string; phieu: string; qty: string }
/** Chuyển động của một mặt hàng trong kỳ, cũ → mới, kèm số phiếu. */
export async function dongThe(tx: Tx, v: PhamVi, item: string, from: string, to: string): Promise<DongThe[]> {
  const { rows } = await sql<Omit<DongThe, 'ngay'> & { luc: Date }>`
    SELECT m.created_at AS luc, m.kho, m.reason, m.source_doc_ref AS doc_ref, m.qty_base::text AS qty, coalesce(s.sale_no, r.return_no, c.transfer_no, x.issue_no, '') AS phieu
      FROM kiot_stock_move m
      LEFT JOIN kiot_sale s ON s.tenant_id = m.tenant_id AND s.doc_ref = m.source_doc_ref
      LEFT JOIN kiot_return r ON r.tenant_id = m.tenant_id AND r.doc_ref = m.source_doc_ref
      LEFT JOIN kiot_chuyen_kho c ON c.tenant_id = m.tenant_id AND c.transfer_ref = m.source_doc_ref
      LEFT JOIN kiot_xuat_dc x ON x.tenant_id = m.tenant_id AND x.issue_ref = m.source_doc_ref
     WHERE m.tenant_id = ${v.t}::bigint AND m.kho = ANY(${v.khos}::text[]) AND m.item_id = ${item} AND ${NGAY} BETWEEN ${from}::date AND ${to}::date ORDER BY m.created_at, m.id`.execute(tx);
  return rows.map(({ luc, ...r }) => ({ ...r, ngay: luc.toISOString(), qty: qty(r.qty) }));
}

// [2026-12-27 04:22 PM Johnny Chu - Chu Hoàng Anh] L4-MAN-TON — thêm mã phụ (alias) và nhóm hàng của danh mục cho màn Báo cáo tồn
export interface Hang { id: string; sku: string; name: string; unit: string; alias: string; group: string }
/** Mọi mặt hàng, kể cả đã ngừng dùng: tồn còn thì báo cáo phải còn. */
export async function tenHang(tx: Tx, t: string, ids: readonly string[]): Promise<Map<string, Hang>> {
  const { rows } = await sql<Hang>`SELECT i.id, i.code AS sku, i.name, i.uom AS unit, coalesce(g.name, '') AS "group",
      coalesce((SELECT string_agg(c.code, ', ' ORDER BY c.code) FROM cc_item_codes c WHERE c.tenant_id = i.tenant_id AND c.item_id = i.id AND c.kind = 'alias' AND c.valid_to IS NULL), '') AS alias
    FROM cc_items i LEFT JOIN cc_categories g ON g.tenant_id = i.tenant_id AND g.id = i.category_id WHERE i.tenant_id = ${t}::bigint AND i.id = ANY(${[...new Set(ids)]}::text[])`.execute(tx);
  return new Map(rows.map((r) => [r.id, r]));
}
export async function timMotHang(tx: Tx, t: string, sku: string): Promise<Omit<Hang, 'alias' | 'group'>> {
  const { rows } = await sql<Omit<Hang, 'alias' | 'group'>>`SELECT id, code AS sku, name, uom AS unit FROM cc_items WHERE tenant_id = ${t}::bigint AND code = ${sku}`.execute(tx);
  if (!rows[0]) throw Errors.notFound(`mặt hàng ${sku}`);
  return rows[0];
}
