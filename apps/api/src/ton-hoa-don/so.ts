// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-28 06:38 PM Johnny Chu - Chu Hoàng Anh] L4-TON-Z — tồn có hoá đơn của một kho, tính ngay lúc hỏi từ số Kế toán lấy gần nhất và tồn đang có ở Kiot.
//   Luật open-ketoan@e387cf7f4:modules/pos/api/domain/stock.ts typedStock: có hoá đơn = tồn tổng − phần Z, phần Z âm tính 0.
//   Tồn tổng lấy theo tồn Kiot trừ độ lệch lúc lấy số: hàng bán, trả, chuyển ở Kiot đã nằm trong tồn Kiot nên không phải trừ lần nữa, dù Kế toán đã ghi hay chưa.
import { sql } from 'kysely';
import type { Tx } from '../ban-hang/nap.js';

/** Số cũ hơn chừng này thì coi như không có: không hiện, không chặn. */
export const HAN_PHUT = 15;
export interface TonHoaDon { item_id: string; sku: string; co: string; z: string; luc: Date }

export async function dangBat(tx: Tx, t: string, chiNhanh: string): Promise<boolean> {
  return (await sql`SELECT 1 FROM kiot_ton_hoa_don_bat WHERE tenant_id = ${t}::bigint AND chi_nhanh = ${chiNhanh} AND bat`.execute(tx)).rows.length > 0;
}

/** Chuyển động ở kho của dòng không lên hoá đơn (cả dòng chuyển sang bill Z sau khi bán): bán, huỷ, khách trả. Đúng các dòng nằm trong extra.zLines gửi Kế toán. */
export const chuyenDongZ = (t: string, kho: string, ids: readonly string[]) => sql`(
  WITH dong AS (
    SELECT l.sale_id, l.line_key FROM kiot_sale_line l WHERE l.tenant_id = ${t}::bigint AND l.item_id = ANY(${[...ids]}::text[]) AND NOT l.send_tax
    UNION SELECT l.sale_id, l.line_key FROM kiot_sale_chuyen_z c JOIN kiot_sale_line l ON l.sale_id = c.sale_id AND l.line_key = c.line_key
     WHERE c.tenant_id = ${t}::bigint AND l.item_id = ANY(${[...ids]}::text[])),
  phieu AS (SELECT s.doc_ref, d.line_key FROM dong d JOIN kiot_sale s ON s.id = d.sale_id
    UNION ALL SELECT r.doc_ref, d.line_key FROM dong d JOIN kiot_return r ON r.sale_id = d.sale_id)
  SELECT m.item_id, m.source_doc_ref AS ref, m.qty_base AS qty FROM phieu p
    JOIN kiot_stock_move m ON m.tenant_id = ${t}::bigint AND m.source_doc_ref = p.doc_ref AND m.source_line_key = p.line_key AND m.kho = ${kho})`;

/** Mặt hàng không có số còn hạn thì không có trong kết quả. */
export async function tonHoaDon(tx: Tx, t: string, kho: string, ids: readonly string[]): Promise<Map<string, TonHoaDon>> {
  if (!ids.length) return new Map();
  const { rows } = await sql<TonHoaDon>`
    WITH s AS (SELECT * FROM kiot_ton_hoa_don WHERE tenant_id = ${t}::bigint AND kho = ${kho} AND item_id = ANY(${[...ids]}::text[]) AND hoi_luc > clock_timestamp() - make_interval(mins => ${HAN_PHUT}::int)),
         zm AS (SELECT item_id, sum(qty) AS q FROM ${chuyenDongZ(t, kho, ids)} x GROUP BY item_id),
         r AS (SELECT s.item_id, i.code AS sku, s.hoi_luc, coalesce(b.qty_base, 0) - s.lech AS tong, greatest(s.z + coalesce(zm.q, 0) - s.z_da_ghi, 0) AS z
                 FROM s JOIN cc_items i ON i.tenant_id = ${t}::bigint AND i.id = s.item_id LEFT JOIN zm ON zm.item_id = s.item_id
                 LEFT JOIN kiot_stock_balance b ON b.tenant_id = ${t}::bigint AND b.kho = ${kho} AND b.item_id = s.item_id)
    SELECT item_id, sku, trim_scale(tong - z)::text AS co, trim_scale(z)::text AS z, hoi_luc AS luc FROM r`.execute(tx);
  return new Map(rows.map((r) => [r.item_id, r]));
}
