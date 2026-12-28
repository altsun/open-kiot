// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 08:42 PM Johnny Chu - Chu Hoàng Anh] L4-TQ — số liệu Thống kê bán hàng của một chi nhánh trong khoảng ngày: đơn, trả, hình thức thu, giờ, kênh, chương trình, hàng bán chạy. ADAPT open-ketoan@e387cf7f4:modules/pos/api/domain/shifts.ts#dashboard, open-pos@104b3075:functions/ajax/class-tgs-pos-ajax-order.php#dashboard_stats. Đọc thẳng sổ bán, không nhớ đệm.
import { sql } from 'kysely';
import { z } from 'zod';
import { defineAction } from '@bizcity/platform/core/actions';
import { money, qty } from '../ban-hang/doc.js';
import { get, ky, kyRa, mo } from './ban-hang.js';
import { donTinh, traTinh } from './nap.js';

const s = z.string(), n = z.number(), TOP = 10;
export const tongQuanAction = defineAction({
  id: 'kiot.report.overview', title: 'Thống kê bán hàng của chi nhánh', permission: 'kiot:ban-hang-xem', effect: 'read', idempotency: 'natural', expose: get('tong-quan'), input: z.object(ky),
  output: z.object({ ...kyRa, orders: n, total: s, tax: s, promo: s, credit: s, offset: s, returns: z.object({ count: n, total: s, refunded: s }), by_method: z.array(z.object({ method: s, amount: s })), by_hour: z.array(z.object({ hour: n, orders: n, total: s })),
    by_source: z.array(z.object({ code: s, name: s, orders: n, total: s, returns: s })), by_promo: z.array(z.object({ id: s, code: s, name: s, orders: n, discount: s, gift_qty: s })), top: z.array(z.object({ sku: s, name: s, qty: s, total: s })) }),
  async handler(ctx, i) {
    const { tx, l, ra } = await mo(ctx, i), don = donTinh(l), tra = traTinh(l);
    const dau = (await sql<{ orders: number; total: string; tax: string; credit: string; offset: string }>`SELECT count(*)::int AS orders, coalesce(sum(s.total), 0)::text AS total, coalesce(sum(s.tax), 0)::text AS tax, coalesce(sum(s.debt_total), 0)::text AS credit, coalesce(sum(s.offset_total), 0)::text AS "offset" FROM kiot_sale s WHERE ${don}`.execute(tx)).rows[0]!;
    // phiếu trả của đơn đổi hàng: phần đối trừ vào đơn mới không phải tiền trả khách
    const hoan = (await sql<{ count: number; total: string; refunded: string }>`SELECT count(*)::int AS count, coalesce(sum(r.total), 0)::text AS total, coalesce(sum(r.total - coalesce(d.dt, 0)), 0)::text AS refunded
      FROM kiot_return r LEFT JOIN LATERAL (SELECT sum(e.offset_total) AS dt FROM kiot_sale e WHERE e.tenant_id = r.tenant_id AND e.exchange_return_id = r.id) d ON true WHERE ${tra}`.execute(tx)).rows[0]!;
    const ht = (await sql<{ method: string; amount: string }>`SELECT method, sum(amount)::text AS amount FROM (SELECT p.method_code AS method, p.amount FROM kiot_sale s JOIN kiot_sale_payment_hl p ON p.tenant_id = s.tenant_id AND p.sale_id = s.id WHERE ${don} AND p.amount > 0
      UNION ALL SELECT h.method_code, h.amount FROM kiot_sale s JOIN kiot_sale_ship h ON h.tenant_id = s.tenant_id AND h.sale_id = s.id WHERE ${don}) x GROUP BY 1 ORDER BY sum(amount) DESC, 1`.execute(tx)).rows;
    const gio = (await sql<{ hour: number; orders: number; total: string }>`SELECT extract(hour FROM s.created_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::int AS hour, count(*)::int AS orders, sum(s.total)::text AS total FROM kiot_sale s WHERE ${don} GROUP BY 1 ORDER BY 1`.execute(tx)).rows;
    // trả hàng vào kênh của đơn gốc; kênh chỉ có trả trong khoảng vẫn có dòng
    const kenh = (await sql<{ code: string; name: string; orders: number; total: string; returns: string }>`SELECT code, max(name) AS name, sum(orders)::int AS orders, sum(total)::text AS total, sum(tra)::text AS returns FROM (
        SELECT s.source_code AS code, s.source_name AS name, 1 AS orders, s.total, 0 AS tra FROM kiot_sale s WHERE ${don}
        UNION ALL SELECT g.source_code, g.source_name, 0, 0, r.total FROM kiot_return r JOIN kiot_sale g ON g.tenant_id = r.tenant_id AND g.id = r.sale_id WHERE ${tra}) x GROUP BY 1 ORDER BY sum(total) - sum(tra) DESC, 1`.execute(tx)).rows;
    const km = (await sql<{ id: string; code: string; name: string; orders: number; discount: string; gift_qty: string }>`SELECT k.program_id AS id, max(k.program_code) AS code, max(k.program_name) AS name, count(DISTINCT s.id)::int AS orders, sum(k.discount)::text AS discount, coalesce(sum(g.qty_base) FILTER (WHERE k.gift_key <> ''), 0)::text AS gift_qty
      FROM kiot_sale s JOIN kiot_sale_khuyen_mai k ON k.tenant_id = s.tenant_id AND k.sale_id = s.id JOIN kiot_sale_line g ON g.tenant_id = k.tenant_id AND g.sale_id = k.sale_id AND g.line_key = k.line_key WHERE ${don} GROUP BY 1 ORDER BY sum(k.discount) DESC, 2`.execute(tx)).rows;
    const top = (await sql<{ sku: string; name: string; qty: string; total: string }>`SELECT g.sku, max(g.name) AS name, sum(g.qty_base)::text AS qty, sum(g.gross)::text AS total FROM kiot_sale s JOIN kiot_sale_line g ON g.tenant_id = s.tenant_id AND g.sale_id = s.id WHERE ${don} GROUP BY 1 ORDER BY sum(g.gross) DESC, 1 LIMIT ${TOP}`.execute(tx)).rows;
    const giam = (await sql<{ v: string }>`SELECT coalesce(sum(k.discount), 0)::text AS v FROM kiot_sale s JOIN kiot_sale_khuyen_mai k ON k.tenant_id = s.tenant_id AND k.sale_id = s.id WHERE ${don}`.execute(tx)).rows[0]!.v;
    return { ...ra, orders: dau.orders, total: money(dau.total), tax: money(dau.tax), promo: money(giam), credit: money(dau.credit), offset: money(dau.offset), returns: { count: hoan.count, total: money(hoan.total), refunded: money(hoan.refunded) },
      by_method: ht.map((x) => ({ method: x.method, amount: money(x.amount) })), by_hour: gio.map((x) => ({ ...x, total: money(x.total) })), by_source: kenh.map((x) => ({ ...x, total: money(x.total), returns: money(x.returns) })),
      by_promo: km.map((x) => ({ ...x, discount: money(x.discount), gift_qty: qty(x.gift_qty) })), top: top.map((x) => ({ ...x, qty: qty(x.qty), total: money(x.total) })) };
  },
});
