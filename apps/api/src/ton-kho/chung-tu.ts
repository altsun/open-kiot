// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 12:36 PM Johnny Chu - Chu Hoàng Anh] L4-TON — từ thẻ kho mở chứng từ gốc, và tìm mã để mở thẻ kho (open-pos BCTK_Sales_Service::doc_detail:336, tgs_pos_stock_card_search).
//   Chỉ mở được chứng từ đã ghi vào kho trong phạm vi người xem.
import { sql } from 'kysely';
import { z } from 'zod';
import { defineAction } from '@bizcity/platform/core/actions';
import { Errors } from '@bizcity/platform/core/errors';
import { fromScaled, SCALE, toScaled } from '@open-kiot/retail-kernel';
import type { Tx } from '../ban-hang/nap.js';
import { doc, get, mo, noi } from './chung.js';

const TIEN = (s: string) => fromScaled(toScaled(s, SCALE.money), SCALE.money), SL = (s: string) => fromScaled(toScaled(s, SCALE.qty), SCALE.qty);
interface Dau { code: string; type_label: string; ngay: Date; note: string; total: string; ma: string; ten: string; dt: string }
interface Dong { sku: string; name: string; unit: string; qty: string; price: string }

/** Đầu chứng từ theo năm loại phiếu có ghi kho; kiểm kê chỉ có chuyển động nên đọc từ sổ. */
async function dau(tx: Tx, t: string, ref: string): Promise<Dau | undefined> {
  const { rows } = await sql<Dau>`
    SELECT sale_no AS code, 'Đơn bán' AS type_label, created_at AS ngay, void_reason AS note, total::text, partner_code AS ma, partner_name AS ten, partner_phone AS dt
      FROM kiot_sale WHERE tenant_id = ${t}::bigint AND doc_ref = ${ref}
    UNION ALL SELECT r.return_no, 'Phiếu trả hàng', r.created_at, concat_ws(' · ', nullif(r.reason, ''), nullif(r.note, '')), r.total::text, s.partner_code, s.partner_name, s.partner_phone
      FROM kiot_return r JOIN kiot_sale s ON s.tenant_id = r.tenant_id AND s.id = r.sale_id WHERE r.tenant_id = ${t}::bigint AND r.doc_ref = ${ref}
    UNION ALL SELECT transfer_no, 'Phiếu chuyển kho', created_at, note, '0', '', '', '' FROM kiot_chuyen_kho WHERE tenant_id = ${t}::bigint AND transfer_ref = ${ref}
    UNION ALL SELECT issue_no, 'Phiếu xuất điều chỉnh', created_at, concat_ws(' · ', reason_label, nullif(note, '')), '0', '', '', '' FROM kiot_xuat_dc WHERE tenant_id = ${t}::bigint AND issue_ref = ${ref}
    UNION ALL SELECT '', 'Kiểm kê', min(created_at), '', '0', '', '', '' FROM kiot_stock_move
      WHERE tenant_id = ${t}::bigint AND source_doc_ref = ${ref} AND reason IN ('opening', 'adjust') HAVING count(*) > 0`.execute(tx);
  return rows[0];
}
async function dong(tx: Tx, t: string, ref: string, khos: readonly string[]): Promise<Dong[]> {
  const { rows } = await sql<Dong>`
    SELECT sku, name, unit, qty, price FROM (
      SELECT l.id, l.sku, l.name, l.unit, l.unit_qty::text AS qty, l.unit_price_gross::text AS price
        FROM kiot_sale s JOIN kiot_sale_line l ON l.tenant_id = s.tenant_id AND l.sale_id = s.id WHERE s.tenant_id = ${t}::bigint AND s.doc_ref = ${ref}
      UNION ALL SELECT l.id, g.sku, g.name, g.unit, l.unit_qty::text, g.unit_price_gross::text
        FROM kiot_return r JOIN kiot_return_line l ON l.tenant_id = r.tenant_id AND l.return_id = r.id
        JOIN kiot_sale_line g ON g.tenant_id = r.tenant_id AND g.sale_id = r.sale_id AND g.line_key = l.line_key WHERE r.tenant_id = ${t}::bigint AND r.doc_ref = ${ref}
      UNION ALL SELECT d.pos, d.sku, d.name, d.unit, d.qty_base::text, '0'
        FROM kiot_chuyen_kho c JOIN kiot_chuyen_kho_dong d ON d.tenant_id = c.tenant_id AND d.transfer_id = c.id WHERE c.tenant_id = ${t}::bigint AND c.transfer_ref = ${ref}
      UNION ALL SELECT d.pos, d.sku, d.name, d.unit, d.unit_qty::text, '0'
        FROM kiot_xuat_dc c JOIN kiot_xuat_dc_dong d ON d.tenant_id = c.tenant_id AND d.issue_id = c.id WHERE c.tenant_id = ${t}::bigint AND c.issue_ref = ${ref}
      UNION ALL SELECT m.id, i.code, i.name, i.uom, m.qty_base::text, '0'
        FROM kiot_stock_move m JOIN cc_items i ON i.tenant_id = m.tenant_id AND i.id = m.item_id
       WHERE m.tenant_id = ${t}::bigint AND m.source_doc_ref = ${ref} AND m.reason IN ('opening', 'adjust') AND m.kho = ANY(${khos}::text[])) x ORDER BY id`.execute(tx);
  return rows;
}

export const chungTuAction = defineAction({
  id: 'kiot.stock.document', title: 'Chứng từ gốc của một dòng thẻ kho', ...doc, expose: get('chung-tu'), input: z.object({ ...noi, ref: z.string().trim().min(1).max(120) }),
  output: z.object({ doc_ref: z.string(), code: z.string(), type_label: z.string(), ngay: z.string(), note: z.string(), total: z.string(), khach: z.object({ ma: z.string(), ten: z.string(), dt: z.string() }),
    items: z.array(z.object({ sku: z.string(), name: z.string(), unit: z.string(), qty: z.string(), price: z.string() })) }),
  async handler(ctx, i) {
    const { tx, t, v } = await mo(ctx, i);
    const { rows } = await sql`SELECT 1 FROM kiot_stock_move WHERE tenant_id = ${t}::bigint AND source_doc_ref = ${i.ref} AND kho = ANY(${v.khos}::text[]) LIMIT 1`.execute(tx);
    const d = rows.length ? await dau(tx, t, i.ref) : undefined;
    if (!d) throw Errors.notFound(`chứng từ ${i.ref}`);
    return { doc_ref: i.ref, code: d.code, type_label: d.type_label, ngay: d.ngay.toISOString(), note: d.note, total: TIEN(d.total), khach: { ma: d.ma, ten: d.ten, dt: d.dt },
      items: (await dong(tx, t, i.ref, v.khos)).map((x) => ({ ...x, qty: SL(x.qty), price: TIEN(x.price) })) };
  },
});

export const timMaAction = defineAction({
  id: 'kiot.stock.find', title: 'Tìm mã hàng để mở thẻ kho', ...doc, expose: get('tim-ma'), input: z.object({ ...noi, q: z.string().trim().max(100).default('') }),
  output: z.object({ rows: z.array(z.object({ item_id: z.string(), sku: z.string(), name: z.string(), unit: z.string(), qty: z.string() })) }),
  async handler(ctx, i) {
    const { tx, t, v } = await mo(ctx, i);
    if (!i.q) return { rows: [] };
    const p = `%${i.q.replace(/[\\%_]/g, '\\$&')}%`;
    // Mọi mã, kể cả chưa khai thuế hay đã ngừng dùng: thẻ kho là sổ, không phải danh sách bán.
    const { rows } = await sql<{ item_id: string; sku: string; name: string; unit: string; qty: string }>`
      SELECT i.id AS item_id, i.code AS sku, i.name, i.uom AS unit,
             coalesce((SELECT sum(b.qty_base) FROM kiot_stock_balance b WHERE b.tenant_id = i.tenant_id AND b.item_id = i.id AND b.kho = ANY(${v.khos}::text[])), 0)::text AS qty
        FROM cc_items i WHERE i.tenant_id = ${t}::bigint AND (i.code ILIKE ${p} OR i.name ILIKE ${p}
              OR EXISTS (SELECT 1 FROM cc_item_codes c WHERE c.tenant_id = i.tenant_id AND c.item_id = i.id AND c.kind IN ('barcode', 'alias') AND c.valid_to IS NULL AND c.code ILIKE ${p}))
       ORDER BY (upper(i.code) = upper(${i.q})) DESC, i.name, i.id LIMIT 15`.execute(tx);
    return { rows: rows.map((r) => ({ ...r, qty: SL(r.qty) })) };
  },
});
