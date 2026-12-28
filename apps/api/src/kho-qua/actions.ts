// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-28 01:43 AM Johnny Chu - Chu Hoàng Anh] L4-KHO-QUA — tồn kho quà ở quầy và chuyển hàng từ kho bán sang kho quà khi quà hết.
//   Port open-pos@104b3075:react/src/features/promotions/giftTransfer.ts: số lượng > 0 và không quá tồn kho bán; phiếu cùng chi nhánh nên xuất và nhận luôn.
import { z } from 'zod';
import { sql } from 'kysely';
import { defineAction } from '@bizcity/platform/core/actions';
import { Errors } from '@bizcity/platform/core/errors';
import { assertCounterStaff, loadItemHeads, loadQuay, quayBranch, type Tx } from '../ban-hang/nap.js';
import { ghi, kiem, lapPhieu, post, viec, xuatPhieu } from '../chuyen-kho/actions.js';
import { loadPhieu, qty, viewPhieu } from '../chuyen-kho/nap.js';
import { chanKhoQuaSai, khoQua } from './kho.js';

const QUAY = z.string().regex(/^[A-Z0-9_.-]{1,20}$/), ITEM = z.string().regex(/^[0-9A-HJKMNP-TV-Z]{26}$/);
export const GHI_CHU = 'Chuyển hàng sang kho quà từ máy bán';

const tonHaiKho = async (tx: Tx, t: string, ids: readonly string[], khos: readonly string[]) => new Map((await sql<{ k: string; q: string }>`
  SELECT kho || '|' || item_id AS k, qty_base::text AS q FROM kiot_stock_balance WHERE tenant_id = ${t}::bigint AND item_id = ANY(${[...ids]}::text[]) AND kho = ANY(${[...khos]}::text[])`.execute(tx)).rows.map((r) => [r.k, qty(r.q)]));

export const giftStockAction = defineAction({
  id: 'kiot.gift-stock.get', title: 'Tồn kho quà và kho bán của quầy', permission: 'kiot:ban-hang-lap', effect: 'read', idempotency: 'natural',
  input: z.object({ quay: QUAY, ids: z.string().regex(/^([0-9A-HJKMNP-TV-Z]{26}(,[0-9A-HJKMNP-TV-Z]{26}){0,99})?$/, 'Tối đa 100 mã, cách nhau dấu phẩy').default('') }),
  output: z.object({ sale_kho: z.string(), gift_kho: z.string().nullable().describe('null = chi nhánh không có kho quà, quà trừ kho bán'), issue: z.string().describe('khác rỗng = kho quà khai sai, không bán được đơn có quà'),
    items: z.array(z.object({ item_id: z.string(), sku: z.string(), name: z.string(), unit: z.string(), sale_qty: z.string(), gift_qty: z.string().describe('tồn dùng để tặng; không có kho quà thì bằng tồn kho bán') })) }),
  expose: { http: { method: 'GET', path: '/api/v1/kiot/ban-hang/kho-qua' }, mcp: true, ai: 'read' },
  branchOf: (ctx, i) => quayBranch(ctx.data.tx as unknown as Tx, ctx.tenant.id, i.quay),
  async handler(ctx, i) {
    const tx = ctx.data.tx as unknown as Tx, t = ctx.tenant.id, quay = await loadQuay(tx, t, i.quay), qua = await khoQua(tx, t, quay), ids = i.ids.split(',').filter(Boolean);
    await assertCounterStaff(tx, t, quay.code, ctx.actor.id);
    const heads = await loadItemHeads(tx, t, ids, quay.kho), ton = await tonHaiKho(tx, t, ids, [quay.kho, qua.kho]);
    return { sale_kho: quay.kho, gift_kho: qua.rieng ? qua.kho : null, issue: qua.loi, items: ids.flatMap((id) => { const h = heads.get(id);
      return h ? [{ item_id: id, sku: h.sku, name: h.name, unit: h.units[0]!.unit, sale_qty: ton.get(`${quay.kho}|${id}`) ?? '0', gift_qty: ton.get(`${qua.kho}|${id}`) ?? '0' }] : []; }) };
  },
});

export const giftTransferAction = defineAction({
  id: 'kiot.gift-stock.transfer', title: 'Chuyển hàng từ kho bán sang kho quà của quầy', permission: 'kiot:ban-hang-lap', ...ghi, expose: post('/kho-qua', 201),
  input: z.object({ quay: QUAY, item_id: ITEM, qty: z.string().regex(/^\d{1,14}(\.\d{1,4})?$/, 'Số lượng lớn hơn 0, tối đa 4 số lẻ, theo ĐVT nhỏ nhất'), note: z.string().trim().max(1000).default('') }),
  branchOf: (ctx, i) => quayBranch(ctx.data.tx as unknown as Tx, ctx.tenant.id, i.quay),
  async handler(ctx, i) {
    // không theo chính sách bán âm: chuyển quá số đang có là ghi khống tồn kho quà
    const v = { ...await viec(ctx), policy: 'block' as const }, quay = await loadQuay(v.tx, v.t, i.quay), qua = await khoQua(v.tx, v.t, quay);
    await assertCounterStaff(v.tx, v.t, quay.code, ctx.actor.id);
    chanKhoQuaSai(qua, quay.chiNhanh);
    if (!qua.rieng) throw Errors.conflict(`Chi nhánh ${quay.chiNhanh || '(chung)'} chưa khai kho quà`, { code: 'GIFT_KHO_NONE' });
    const { from, to, lines } = await kiem(ctx, v, { from_kho: quay.kho, from_branch: quay.chiNhanh, to_kho: qua.kho, to_branch: quay.chiNhanh, note: '', lines: [{ line_key: '1', item_id: i.item_id, qty: i.qty, note: '', lot_no: '' }] });
    const id = await lapPhieu(ctx, { from, to, note: i.note || GHI_CHU }, lines);
    await xuatPhieu(ctx, v, id, true);
    return viewPhieu(await loadPhieu(v.tx, v.t, id), 'out');
  },
});
