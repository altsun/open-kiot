// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-28 06:38 PM Johnny Chu - Chu Hoàng Anh] L4-TON-Z — tồn có hoá đơn và phần Z cho bảng hàng của máy bán; công tắc theo chi nhánh, mặc định tắt.
import { z } from 'zod';
import { sql } from 'kysely';
import { defineAction } from '@bizcity/platform/core/actions';
import { assertCounterStaff, loadQuay, quayBranch, type Tx } from '../ban-hang/nap.js';
import { fundBranch } from '../quy/nap.js';
import { dangBat, HAN_PHUT, tonHoaDon } from './so.js';

const QUAY = z.string().regex(/^[A-Z0-9_.-]{1,20}$/), PATH = '/api/v1/kiot/cai-dat/ton-hoa-don';

export const invoicedStockAction = defineAction({
  id: 'kiot.invoiced-stock.get', title: 'Tồn có hoá đơn và phần không hoá đơn ở kho bán của quầy', permission: 'kiot:ban-hang-lap', effect: 'read', idempotency: 'natural',
  input: z.object({ quay: QUAY, ids: z.string().regex(/^[0-9A-HJKMNP-TV-Z]{26}(,[0-9A-HJKMNP-TV-Z]{26}){0,99}$/, 'Từ 1 đến 100 mã, cách nhau dấu phẩy') }),
  output: z.object({ enabled: z.boolean().describe('false = chi nhánh không tách tồn theo hoá đơn'), items: z.array(z.object({ item_id: z.string(), invoiced: z.string().describe('bán được cho dòng hàng thường, ĐVT nhỏ nhất'), z: z.string().describe('phần không hoá đơn'), at: z.string().describe('giờ lấy số từ Kế toán') }))
    .describe('mặt hàng không có số còn hạn thì không có ở đây') }),
  expose: { http: { method: 'GET', path: '/api/v1/kiot/ban-hang/ton-hoa-don' }, mcp: true, ai: 'read' },
  branchOf: (ctx, i) => quayBranch(ctx.data.tx as unknown as Tx, ctx.tenant.id, i.quay),
  async handler(ctx, i) {
    const tx = ctx.data.tx as unknown as Tx, t = ctx.tenant.id, quay = await loadQuay(tx, t, i.quay);
    await assertCounterStaff(tx, t, quay.code, ctx.actor.id);
    if (!(await dangBat(tx, t, quay.chiNhanh))) return { enabled: false, items: [] };
    return { enabled: true, items: [...(await tonHoaDon(tx, t, quay.kho, i.ids.split(','))).values()].map((x) => ({ item_id: x.item_id, invoiced: x.co, z: x.z, at: x.luc.toISOString() })) };
  },
});

const dong = z.object({ chi_nhanh: z.string(), enabled: z.boolean(), connected: z.boolean().describe('đã nối Kế toán'), asked_at: z.string().nullable(), fresh: z.boolean().describe('số còn hạn: đang hiện và đang chặn'), items: z.number(), unsure: z.number().describe('mặt hàng chờ rõ phiếu, giữ số cũ'), issue: z.string() });
const list = z.object({ branches: z.array(dong) });
async function tinhTrang(tx: Tx, t: string, scope: readonly string[] | null): Promise<z.infer<typeof list>> {
  const { rows } = await sql<Omit<z.infer<typeof dong>, 'asked_at'> & { asked_at: Date | null }>`
    SELECT q.cn AS chi_nhanh, coalesce(b.bat, false) AS enabled, EXISTS (SELECT 1 FROM kiot_accounting_shop c WHERE c.tenant_id = ${t}::bigint AND c.enabled) AS connected, l.hoi_luc AS asked_at,
           coalesce(l.hoi_luc > now() - make_interval(mins => ${HAN_PHUT}::int) AND l.loi = '', false) AS fresh, coalesce(l.so_ma, 0) AS items, coalesce(l.chua_ro, 0) AS unsure, coalesce(l.loi, '') AS issue
      FROM (SELECT chi_nhanh AS cn, min(kho) AS kho FROM kiot_quay WHERE tenant_id = ${t}::bigint AND archived_at IS NULL GROUP BY 1) q
      LEFT JOIN kiot_ton_hoa_don_bat b ON b.tenant_id = ${t}::bigint AND b.chi_nhanh = q.cn LEFT JOIN kiot_ton_hoa_don_lan l ON l.tenant_id = ${t}::bigint AND l.kho = q.kho ORDER BY 1`.execute(tx);
  return { branches: rows.filter((r) => !scope || scope.includes(r.chi_nhanh)).map((r) => ({ ...r, asked_at: r.asked_at?.toISOString() ?? null })) };
}

export const invoicedStockRuleGetAction = defineAction({
  id: 'kiot.invoiced-stock-rule.get', title: 'Xem công tắc tồn có hoá đơn của từng chi nhánh', permission: 'kiot:cau-hinh-xem', effect: 'read', idempotency: 'natural',
  input: z.object({}), output: list, expose: { http: { method: 'GET', path: PATH }, mcp: false, ai: 'read' },
  handler: (ctx) => tinhTrang(ctx.data.tx as unknown as Tx, ctx.tenant.id, ctx.branchScope ?? null),
});
export const invoicedStockRuleSetAction = defineAction({
  id: 'kiot.invoiced-stock-rule.set', title: 'Bật, tắt tồn có hoá đơn của một chi nhánh', permission: 'kiot:cau-hinh-sua', effect: 'write', idempotency: 'required', sideEffects: ['settings'],
  input: z.object({ chi_nhanh: z.string().regex(/^([A-Z0-9_.-]{1,20})?$/), enabled: z.boolean() }), output: list, expose: { http: { method: 'PUT', path: PATH }, mcp: false, ai: 'deny' },
  branchOf: async (ctx, i) => fundBranch(ctx.data.tx as unknown as Tx, ctx.tenant.id, i.chi_nhanh), evidence: { objectType: 'kiot.invoiced-stock-rule', objectId: (i) => i.chi_nhanh || 'mac-dinh' },
  async handler(ctx, i) {
    const tx = ctx.data.tx as unknown as Tx, t = ctx.tenant.id, cn = await fundBranch(tx, t, i.chi_nhanh);
    await sql`INSERT INTO kiot_ton_hoa_don_bat (tenant_id, chi_nhanh, bat, updated_by, updated_by_name) VALUES (${t}::bigint, ${cn}, ${i.enabled}, ${ctx.actor.id}, ${ctx.actor.name.slice(0, 200)})
      ON CONFLICT (tenant_id, chi_nhanh) DO UPDATE SET bat = excluded.bat, updated_by = excluded.updated_by, updated_by_name = excluded.updated_by_name, updated_at = now()`.execute(tx);
    return tinhTrang(tx, t, ctx.branchScope ?? null);
  },
});
