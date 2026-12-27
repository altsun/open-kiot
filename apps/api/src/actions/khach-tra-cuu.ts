// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 08:04 PM Johnny Chu - Chu Hoàng Anh] L1-TRA-CUU — tra cứu lịch sử mua của một khách ở mọi chi nhánh (open-pos@104b3075:react/src/features/customers/lookup.ts): mua ở chi nhánh nào, đơn nào. Số do máy chủ cộng, không cộng ở màn.
import { z } from 'zod';
import { sql } from 'kysely';
import { defineAction } from '@bizcity/platform/core/actions';
import { Errors } from '@bizcity/platform/core/errors';
import { WALK_IN } from '@open-kiot/retail-kernel';
import { money, qty } from '../ban-hang/doc.js';
import { findCustomers } from '../ban-hang/khach.js';
import type { Tx } from '../ban-hang/nap.js';
import { CODE, customer } from './khach.js';

const branch = z.object({ chi_nhanh: z.string(), orders: z.number(), total: z.string(), last_order_at: z.string() });
interface Shop { chi_nhanh: string; orders: number; total: string; last_at: Date; rows: number }
interface Row { sale_id: string; sale_no: string; chi_nhanh: string; created_at: Date; sale_status: string; items: string; total: string; z: boolean }

export const customerLookupAction = defineAction({
  id: 'kiot.customer.lookup', title: 'Tra cứu lịch sử mua của khách ở mọi chi nhánh',
  permission: 'kiot:ban-hang-lap', effect: 'read', idempotency: 'natural',
  input: z.object({ code: CODE, chi_nhanh: z.string().max(20).optional(), /** Chỉ chi nhánh chưa đặt mã: action-client của lõi bỏ tham số rỗng nên không gửi được chi_nhanh trống. */ chua_ma: z.literal('1').optional(), page: z.coerce.number().int().min(1).max(100000).default(1), page_size: z.coerce.number().int().min(1).max(200).default(200) }),
  output: z.object({ customer, branches: z.array(branch), orders: z.number(), sum_total: z.string(), last_order_at: z.string().nullable(), total: z.number(), page: z.number(), pages: z.number(),
    items: z.array(z.object({ sale_id: z.string(), sale_no: z.string(), chi_nhanh: z.string(), created_at: z.string(), sale_status: z.string(), items: z.string(), total: z.string(), bill_z: z.boolean() })) }),
  expose: { http: { method: 'GET', path: '/api/v1/kiot/khach/:code/tra-cuu' }, mcp: false, ai: 'read' },
  async handler(ctx, i) {
    const at = i.chua_ma ? '' : i.chi_nhanh, tx = ctx.data.tx as unknown as Tx, t = ctx.tenant.id, c = (await findCustomers(tx, t, { code: i.code }))[0];
    if (!c) throw Errors.notFound(`khách ${i.code}`);
    const mine = sql`kiot_sale s JOIN kiot_quay q ON q.id = s.quay_id AND q.tenant_id = s.tenant_id WHERE s.tenant_id = ${t}::bigint AND s.partner_code = ${i.code} AND s.partner_code <> ${WALK_IN}`;
    // số đơn không tính đơn huỷ, tiền chỉ cộng đơn hoàn tất, nơi mua gần nhất đứng trước (shopsOf)
    const shops = (await sql<Shop>`SELECT q.chi_nhanh, count(*) FILTER (WHERE s.sale_status <> 'voided')::int AS orders, coalesce(sum(s.total) FILTER (WHERE s.sale_status NOT IN ('awaiting_payment', 'voided')), 0)::text AS total,
        max(s.created_at) AS last_at, count(*)::int AS rows FROM ${mine} GROUP BY q.chi_nhanh ORDER BY max(s.created_at) DESC, q.chi_nhanh`.execute(tx)).rows;
    const sum = (await sql<{ s: string }>`SELECT coalesce(sum(s.total) FILTER (WHERE s.sale_status NOT IN ('awaiting_payment', 'voided')), 0)::text AS s FROM ${mine}`.execute(tx)).rows[0]!.s;
    const total = shops.filter((x) => at === undefined || x.chi_nhanh === at).reduce((n, x) => n + x.rows, 0);
    const { rows } = await sql<Row>`SELECT s.doc_ref AS sale_id, s.sale_no, q.chi_nhanh, s.created_at, s.sale_status, s.total::text,
        (SELECT coalesce(sum(l.unit_qty), 0)::text FROM kiot_sale_line l WHERE l.tenant_id = s.tenant_id AND l.sale_id = s.id) AS items,
        EXISTS (SELECT 1 FROM kiot_sale_line l WHERE l.tenant_id = s.tenant_id AND l.sale_id = s.id AND l.bill_z) AS z
      FROM ${mine} AND (${at ?? null}::text IS NULL OR q.chi_nhanh = ${at ?? null}) ORDER BY s.id DESC LIMIT ${i.page_size} OFFSET ${(i.page - 1) * i.page_size}`.execute(tx);
    return {
      customer: c, orders: shops.reduce((n, x) => n + x.orders, 0), sum_total: money(sum), last_order_at: shops[0]?.last_at.toISOString() ?? null, total, page: i.page, pages: Math.max(1, Math.ceil(total / i.page_size)),
      branches: shops.map((x) => ({ chi_nhanh: x.chi_nhanh, orders: x.orders, total: money(x.total), last_order_at: x.last_at.toISOString() })),
      items: rows.map((r) => ({ sale_id: r.sale_id, sale_no: r.sale_no, chi_nhanh: r.chi_nhanh, created_at: r.created_at.toISOString(), sale_status: r.sale_status, items: qty(r.items), total: money(r.total), bill_z: r.z })),
    };
  },
});
