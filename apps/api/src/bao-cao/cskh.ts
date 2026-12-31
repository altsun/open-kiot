// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 08:33 PM Johnny Chu - Chu Hoàng Anh] L4-BCB-3 — sổ chăm sóc khách hàng: dòng hàng của phiếu bán kèm khách, địa chỉ, ngày sinh. PORT open-pos@104b3075:functions/class-tgs-pos-bctk-sales-service.php#cskh. Có thông tin khách nên cần quyền lập đơn như ô tìm khách.
import { sql } from 'kysely';
import { z } from 'zod';
import { defineAction } from '@bizcity/platform/core/actions';
import { qty } from '../ban-hang/doc.js';
import { profiles } from '../ban-hang/ho-so-khach.js';
import { get, ky, kyRa, mo, trang } from './ban-hang.js';
import { donTinh, like } from './nap.js';
import { noLike } from '../ban-hang/so-phieu.js';

const s = z.string();
const dong = z.object({ key: s, sale_id: s, doc: s, created_at: s, sku: s, name: s, qty: s, base_unit: s, partner_code: s, partner_name: s, partner_phone: s, address: s, birthday: s.nullable(), note: s });
type Dong = Omit<z.infer<typeof dong>, 'created_at'> & { created_at: Date };
export const soCskhAction = defineAction({
  id: 'kiot.report.care-log', title: 'Sổ chăm sóc khách hàng, một dòng một mặt hàng đã bán', permission: 'kiot:ban-hang-lap', effect: 'read', idempotency: 'natural', expose: { ...get('cham-soc-khach'), mcp: false },
  input: z.object({ ...ky, q: s.trim().max(100).default(''), ...trang }),
  output: z.object({ ...kyRa, total: z.number(), page: z.number(), page_size: z.number(), customers: z.number(), sums: z.object({ qty: s }), items: z.array(dong) }),
  async handler(ctx, i) {
    const { tx, l, ra } = await mo(ctx, i), p = i.q ? like(i.q) : null;
    // hồ sơ khách chỉ thêm địa chỉ và ngày sinh; tên, số điện thoại là của phiếu
    const d = sql`h AS (${profiles(l.t)}), d AS (SELECT s.doc_ref || ':' || l.line_key AS key, s.doc_ref AS sale_id, s.sale_no AS doc, s.created_at, l.sku, l.name, l.qty_base, i.uom AS base_unit, s.partner_code, s.partner_name, s.partner_phone,
        coalesce(h.address, '') AS address, h.birthday, s.note, s.id AS so, l.id AS lid
      FROM kiot_sale s JOIN kiot_sale_line l ON l.tenant_id = s.tenant_id AND l.sale_id = s.id JOIN cc_items i ON i.tenant_id = l.tenant_id AND i.id = l.item_id LEFT JOIN h ON h.code = s.partner_code
     WHERE ${donTinh(l)} AND (${p}::text IS NULL OR ${noLike('s', p)} OR l.sku ILIKE ${p} OR l.name ILIKE ${p} OR s.partner_code ILIKE ${p} OR s.partner_name ILIKE ${p} OR s.partner_phone ILIKE ${p}))`;
    const tong = (await sql<{ n: number; khach: number; qty: string }>`WITH ${d} SELECT count(*)::int AS n, count(DISTINCT coalesce(nullif(partner_phone, ''), nullif(partner_name, '')))::int AS khach, coalesce(sum(qty_base), 0)::text AS qty FROM d`.execute(tx)).rows[0]!;
    const { rows } = await sql<Dong>`WITH ${d} SELECT key, sale_id, doc, created_at, sku, name, qty_base::text AS qty, base_unit, partner_code, partner_name, partner_phone, address, birthday, note FROM d ORDER BY created_at DESC, so DESC, lid LIMIT ${i.page_size} OFFSET ${(i.page - 1) * i.page_size}`.execute(tx);
    return { ...ra, total: tong.n, page: i.page, page_size: i.page_size, customers: tong.khach, sums: { qty: qty(tong.qty) }, items: rows.map((r) => ({ ...r, created_at: r.created_at.toISOString(), qty: qty(r.qty) })) };
  },
});
