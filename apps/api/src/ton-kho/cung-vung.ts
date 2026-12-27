// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 10:06 PM Johnny Chu - Chu Hoàng Anh] L4-TON-VUNG — tồn của các chi nhánh cùng vùng cho máy bán. Theo open-ketoan@e387cf7f4:modules/pos/api/actions/stock-others.ts: kho bán mặc định của từng chi nhánh, ĐVT nhỏ nhất, chỉ số lượng.
import { sql } from 'kysely';
import { z } from 'zod';
import { defineAction } from '@bizcity/platform/core/actions';
import { counterForRead } from '../ban-hang/doc.js';
import { quayBranch, type Tx } from '../ban-hang/nap.js';
import { khoBan } from '../dinh-muc/nap.js';

/** Cố ý vượt phạm vi chi nhánh của người gọi: đó là việc của màn này, nên chỉ trả mã, tên và số lượng. */
export const tonCungVungAction = defineAction({
  id: 'kiot.stock.nearby', title: 'Tồn một mặt hàng ở các chi nhánh cùng vùng', permission: 'kiot:ban-hang-xem', effect: 'read', idempotency: 'natural',
  input: z.object({ quay: z.string().trim().min(1).max(20), item_id: z.string().regex(/^[0-9A-HJKMNP-TV-Z]{26}$/) }),
  output: z.object({ region: z.string().nullable(), shops: z.array(z.object({ chi_nhanh: z.string(), name: z.string(), qty: z.string() })) }),
  expose: { http: { method: 'GET', path: '/api/v1/kiot/ton-kho/cung-vung' }, mcp: true, ai: 'read' },
  branchOf: (ctx, i) => quayBranch(ctx.data.tx as unknown as Tx, ctx.tenant.id, i.quay),
  async handler(ctx, i) {
    const tx = ctx.data.tx as unknown as Tx, t = ctx.tenant.id;
    await counterForRead(tx, t, i.quay, ctx.actor.id);
    const cn = await quayBranch(tx, t, i.quay), { rows } = await sql<{ chi_nhanh: string; vung: string; ten: string }>`SELECT b.chi_nhanh, b.vung, b.ten FROM kiot_vung_ban a JOIN kiot_vung_ban b ON b.tenant_id = a.tenant_id AND b.vung = a.vung WHERE a.tenant_id = ${t}::bigint AND a.chi_nhanh = ${cn}`.execute(tx);
    const kho = await khoBan(tx, t), other = rows.flatMap((r) => (r.chi_nhanh !== cn && kho.has(r.chi_nhanh) ? [{ ...r, kho: kho.get(r.chi_nhanh)! }] : []));
    const ton = new Map((await sql<{ kho: string; q: string }>`SELECT kho, trim_scale(qty_base)::text AS q FROM kiot_stock_balance WHERE tenant_id = ${t}::bigint AND item_id = ${i.item_id} AND kho = ANY(${other.map((o) => o.kho)}::text[])`.execute(tx)).rows.map((r) => [r.kho, r.q]));
    const shops = other.map((o) => ({ chi_nhanh: o.chi_nhanh, name: o.ten, qty: ton.get(o.kho) ?? '0' }));
    return { region: rows[0]?.vung ?? null, shops: shops.sort((a, b) => Number(b.qty) - Number(a.qty) || (a.chi_nhanh < b.chi_nhanh ? -1 : 1)) };
  },
});
