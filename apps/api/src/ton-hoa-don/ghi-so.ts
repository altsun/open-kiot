// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-28 06:38 PM Johnny Chu - Chu Hoàng Anh] L4-TON-Z — chốt số Kế toán vừa trả thành độ lệch so với tồn Kiot, trong MỘT câu lệnh để tồn, phiếu và trạng thái gửi cùng một thời điểm.
import { sql } from 'kysely';
import type { Tx } from '../ban-hang/nap.js';
import type { SoKeToan } from './keo.js';
import { chuyenDongZ } from './so.js';

/**
 * luc: giờ CSDL trước khi hỏi. Phiếu Kiot biết đã ghi trước giờ đó thì chắc đã nằm trong số Kế toán.
 * Phân loại phiếu: 'chua' = chắc Kế toán chưa ghi (chưa gửi, đơn chờ tiền, hoặc tra hai lần đều chưa); 'mo' = không chắc (đang gửi, đang huỷ, có bản sửa, chờ người xử lý). Còn lại coi như đã ghi.
 * Kiot vừa đổi phiếu (huỷ đơn đã gửi) mà hàng đợi gửi chưa biết thì phiếu đó cũng 'mo': Kế toán còn giữ bản cũ, dù cộng dồn chuyển động ở Kiot đã về 0.
 * Trả số mặt hàng ghi được; mặt hàng có phiếu 'mo' giữ nguyên số lần trước.
 */
export async function ghiSo(tx: Tx, t: string, kho: string, luc: string, so: readonly SoKeToan[], biet: { da: readonly string[]; chua: readonly string[] }): Promise<number> {
  if (!so.length) return 0;
  const ids = so.map((x) => x.item_id);
  const r = await sql`
    WITH vao AS (SELECT * FROM unnest(${ids}::text[], ${so.map((x) => x.tong)}::numeric[], ${so.map((x) => x.z)}::numeric[]) AS u(item_id, tong, z)),
    gui AS (SELECT d.*, regexp_replace(d.doc_ref, ':(nhan|xuat):[0-9]+$', '') AS goc,
        EXISTS (SELECT 1 FROM kiot_accounting_delivery o WHERE o.tenant_id = d.tenant_id AND o.doc_ref = d.doc_ref AND o.version < d.version AND o.sent_count > 0) AS sua
      FROM kiot_accounting_delivery d
     WHERE d.tenant_id = ${t}::bigint AND d.ledger = 'post' AND d.doc_type IN ('sale', 'sale_return', 'transfer', 'stock_adjustment') AND (d.status <> 'posted' OR d.cancel_requested_at IS NOT NULL OR d.settled_at >= ${luc}::timestamptz)
       AND NOT EXISTS (SELECT 1 FROM kiot_accounting_delivery x WHERE x.tenant_id = d.tenant_id AND x.doc_ref = d.doc_ref AND x.version > d.version)),
    loai AS (SELECT goc, doc_ref, CASE
        WHEN status = 'cancelled' AND (sent_count = 0 OR settled_at < ${luc}::timestamptz) THEN 'da'
        WHEN sua OR cancel_requested_at IS NOT NULL OR status IN ('cancelled', 'rejected_blocked') THEN 'mo'
        WHEN sent_count = 0 OR doc_ref = ANY(${[...biet.chua]}::text[]) THEN 'chua'
        WHEN doc_ref = ANY(${[...biet.da]}::text[]) THEN 'da' ELSE 'mo' END AS loai FROM gui),
    doi AS (SELECT DISTINCT o.subject AS ref FROM event_deliveries e JOIN event_outbox o ON o.id = e.event_id
      WHERE o.tenant_id = ${t}::bigint AND e.consumer = 'kiot.accounting-queue' AND e.status IN ('pending', 'dead') AND EXISTS (SELECT 1 FROM kiot_accounting_delivery d
        WHERE d.tenant_id = o.tenant_id AND (d.doc_ref = o.subject OR d.doc_ref LIKE o.subject || ':%') AND d.sent_count > 0)),
    -- phiếu chuyển kho có nhiều chứng từ (xuất, từng lần nhận): lẫn lộn thì không chắc
    phieu AS (SELECT l.goc AS ref, CASE WHEN bool_and(l.loai = 'da') THEN 'da' WHEN bool_and(l.loai = 'chua') AND count(*) = (SELECT count(DISTINCT a.doc_ref) FROM kiot_accounting_delivery a
          WHERE a.tenant_id = ${t}::bigint AND (a.doc_ref = l.goc OR a.doc_ref LIKE l.goc || ':%')) THEN 'chua' ELSE 'mo' END AS loai FROM loai l WHERE l.goc NOT IN (SELECT ref FROM doi) GROUP BY l.goc
      UNION ALL SELECT ref, 'mo' FROM doi),
    dich AS (SELECT m.item_id, m.source_doc_ref AS ref, sum(m.qty_base) AS q FROM kiot_stock_move m
      WHERE m.tenant_id = ${t}::bigint AND m.kho = ${kho} AND m.item_id = ANY(${ids}::text[]) AND m.source_doc_ref IN (SELECT ref FROM phieu WHERE loai <> 'da') GROUP BY 1, 2
      -- vừa lập, chưa vào hàng đợi gửi: đơn chờ tiền thì Kế toán chắc chưa có, còn lại chờ lượt sau
      UNION ALL SELECT m.item_id, m.source_doc_ref, sum(m.qty_base) FROM kiot_stock_move m JOIN kiot_accounting_shop c ON c.tenant_id = m.tenant_id
      WHERE m.tenant_id = ${t}::bigint AND m.kho = ${kho} AND m.item_id = ANY(${ids}::text[]) AND m.reason <> 'opening' AND m.created_at >= greatest(c.connected_at, now() - interval '7 days')
        AND NOT EXISTS (SELECT 1 FROM kiot_accounting_delivery d WHERE d.tenant_id = m.tenant_id AND d.doc_ref = m.source_doc_ref) GROUP BY 1, 2),
    xep AS (SELECT d.item_id, d.ref, d.q, coalesce(p.loai, CASE WHEN EXISTS (SELECT 1 FROM kiot_sale s WHERE s.tenant_id = ${t}::bigint AND s.doc_ref = d.ref AND s.sale_status = 'awaiting_payment') THEN 'chua' ELSE 'mo' END) AS loai
      FROM dich d LEFT JOIN phieu p ON p.ref = d.ref WHERE d.q <> 0 OR p.loai = 'mo'),
    zm AS (SELECT x.item_id, sum(x.qty) AS q FROM ${chuyenDongZ(t, kho, ids)} x WHERE NOT EXISTS (SELECT 1 FROM xep WHERE xep.ref = x.ref AND xep.item_id = x.item_id AND xep.loai = 'chua') GROUP BY 1)
    INSERT INTO kiot_ton_hoa_don AS k (tenant_id, kho, item_id, tong, z, lech, z_da_ghi, hoi_luc)
    SELECT ${t}::bigint, ${kho}, v.item_id, v.tong, v.z,
           coalesce((SELECT b.qty_base FROM kiot_stock_balance b WHERE b.tenant_id = ${t}::bigint AND b.kho = ${kho} AND b.item_id = v.item_id), 0)
             - coalesce((SELECT sum(q) FROM xep WHERE xep.item_id = v.item_id), 0) - v.tong,
           coalesce((SELECT q FROM zm WHERE zm.item_id = v.item_id), 0), ${luc}::timestamptz
      FROM vao v WHERE NOT EXISTS (SELECT 1 FROM xep WHERE xep.item_id = v.item_id AND xep.loai = 'mo') ORDER BY v.item_id
    ON CONFLICT (tenant_id, kho, item_id) DO UPDATE SET tong = excluded.tong, z = excluded.z, lech = excluded.lech, z_da_ghi = excluded.z_da_ghi, hoi_luc = excluded.hoi_luc WHERE k.hoi_luc < excluded.hoi_luc`.execute(tx);
  return Number(r.numAffectedRows ?? 0);
}
