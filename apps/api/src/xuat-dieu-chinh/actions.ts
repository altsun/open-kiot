// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 02:18 PM Johnny Chu - Chu Hoàng Anh] L4-XUAT-DC — lập phiếu xuất điều chỉnh (trừ tồn ngay) và huỷ (cộng lại đúng số đã trừ).
//   Luôn chặn vượt tồn, kể cả khi cửa hàng cho bán âm: hai hệ cũ đều chặn (adjustment-export.php create_request; phieu.ts overStock).
//   OpenPOS so tồn từng dòng nên hai dòng cùng mã lọt qua; ở đây cộng theo mã như Kế toán. Không giá vốn, không bút toán: sự kiện mang lý do cho Kế toán định khoản.
import { sql } from 'kysely';
import { z } from 'zod';
import { ulidFrom } from '@bizcity/contracts';
import { defineAction, type ActionContext, type ActionSideEffect } from '@bizcity/platform/core/actions';
import { Errors } from '@bizcity/platform/core/errors';
import { EXPORT_REASONS, exportReasonLabel, overStock, toBaseQty, type ExportReason } from '@open-kiot/retail-kernel';
import { loadItemHeads } from '../ban-hang/nap.js';
import { viec } from '../chuyen-kho/actions.js';
import { cong, khoa, tru, type Viec } from '../chuyen-kho/ghi.js';
import { assertSide, khoLedger, loadDau, qty } from '../chuyen-kho/nap.js';
import { chiNhanh, khoBanCua } from '../dinh-muc/nap.js';
import { today } from '../quy/nap.js';
import { chenPhieuX, Cn, loadPhieuX, phieuXOut, Ref, tonKho, viewPhieuX, type DongX } from './nap.js';

const sideEffects: ActionSideEffect[] = ['documents'];
const ghi = { effect: 'write' as const, idempotency: 'required' as const, sideEffects, output: phieuXOut, evidence: { objectType: 'kiot.stock-issue', objectId: (_i: unknown, o: { issue_ref: string }) => o.issue_ref } };
const post = (path: string, status?: 201) => ({ http: { method: 'POST' as const, path: `/api/v1/kiot/xuat-dieu-chinh${path}`, ...(status ? { status } : {}) }, mcp: false, ai: 'deny' as const });
const MA = EXPORT_REASONS.map(([c]) => c) as [ExportReason, ...ExportReason[]];

async function xong(ctx: ActionContext, v: Viec, ref: string, event: 'posted' | 'cancelled', ledger: string) {
  const p = await loadPhieuX(v.tx, v.t, ref), view = viewPhieuX(p), version = await ctx.documents.saveVersion(ref as never, view);
  if (version !== p.version) throw Errors.conflict('Phiên bản chứng từ lệch với phiếu', { code: 'VERSION_MISMATCH' });
  await ctx.events.emit(`kiot.stock-issue.${event}`, { issue_ref: ref, issue_no: p.issue_no, version, doc_date: p.doc_date, chi_nhanh: p.chi_nhanh, kho: p.kho, reason_code: p.reason_code, note: p.note, cancel_reason: p.cancel_reason,
    lines: p.lines.map(({ line_key, item_id, sku, base_unit, qty_base }) => ({ line_key, item_id, sku, unit: base_unit, qty_base })), ledger }, { subject: ref, version, dedupeKey: `${ref}@${version}` });
  return view;
}

export const xuatDcLapAction = defineAction({
  id: 'kiot.stock-issue.create', title: 'Lập phiếu xuất điều chỉnh, trừ tồn ngay', permission: 'kiot:xuat-dc-lap', ...ghi, expose: post('', 201),
  input: z.object({ chi_nhanh: Cn, kho: z.string().regex(/^[A-Z0-9_.-]{1,20}$/).optional().describe('Bỏ trống = kho bán của chi nhánh'), reason_code: z.enum(MA).default(MA[0]), note: z.string().trim().max(1000).default(''),
    lines: z.array(z.object({ line_key: z.string().regex(/^[A-Za-z0-9_-]{1,40}$/), item_id: z.string().regex(/^[0-9A-HJKMNP-TV-Z]{26}$/), unit: z.string().max(20).optional().describe('Bỏ trống = ĐVT nhỏ nhất'),
      qty: z.string().regex(/^\d{1,14}(\.\d{1,4})?$/, 'Số lượng ≥ 0, tối đa 4 số lẻ') })).max(500) }),
  async handler(ctx, i) {
    const v: Viec = { ...(await viec(ctx)), policy: 'block' }, cn = await chiNhanh(v.tx, v.t, ctx.branchScope, i.chi_nhanh), dau = await loadDau(v.tx, v.t, i.kho ?? (await khoBanCua(v.tx, v.t, cn)), cn, 'Kho xuất');
    // kho tổng không quầy thì chi nhánh nào cũng "không phải của mình"
    if (dau.branch !== cn) throw Errors.validation(`Kho ${dau.kho} không thuộc chi nhánh ${cn}`, { code: 'KHO_BRANCH_MISMATCH', kho: dau.kho });
    const ledger = await khoLedger(v.tx, v.t, [dau]), xin = i.lines.filter((l) => qty(l.qty) !== '0');
    if (!xin.length) throw Errors.validation('Phiếu chưa có dòng sản phẩm hợp lệ', { code: 'NO_LINES' });
    if (new Set(xin.map((l) => l.line_key)).size !== xin.length) throw Errors.validation('Trùng khoá dòng', { code: 'LINE_DUPLICATE' });
    const ids = xin.map((l) => l.item_id), heads = await loadItemHeads(v.tx, v.t, ids, dau.kho);
    for (const l of xin) if (!heads.has(l.item_id)) throw Errors.validation(`Dòng ${l.line_key}: mặt hàng không có hoặc đã ngừng dùng`, { code: 'ITEM_UNKNOWN', line_key: l.line_key });
    const cam = (await sql<{ item_id: string }>`SELECT item_id FROM kiot_hang_ban WHERE tenant_id = ${v.t}::bigint AND item_id = ANY(${ids}::text[]) AND NOT cho_xuat_dc AND NOT khong_ban ORDER BY item_id LIMIT 1`.execute(v.tx)).rows[0];
    if (cam) throw Errors.validation(`Mặt hàng ${heads.get(cam.item_id)!.sku} không được phép xuất điều chỉnh`, { code: 'ITEM_NOT_ISSUABLE', item_id: cam.item_id });
    await khoa(v, [dau.kho], ids);
    const ton = await tonKho(v.tx, v.t, dau.kho, ids);
    const lines = xin.map((l): DongX => {
      const h = heads.get(l.item_id)!, b = toBaseQty(l.qty, l.unit, h.units);
      if (!b.ok) throw Errors.validation(b.code === 'UNIT_UNKNOWN' ? `${h.sku} không có ĐVT "${l.unit}"` : `${h.sku}: số lượng quy về ${h.units[0]!.unit} phải lớn hơn 0 và không quá 4 số lẻ`, { code: b.code, line_key: l.line_key });
      return { line_key: l.line_key, item_id: l.item_id, sku: h.sku, name: h.name, unit: l.unit ?? h.units[0]!.unit, unit_ratio: b.ratio, unit_qty: qty(l.qty), base_unit: h.units[0]!.unit, qty_base: b.qtyBase, stock_at: ton.get(l.item_id) ?? '0' };
    });
    const qua = overStock(lines.map((l) => ({ itemId: l.item_id, qty: l.qty_base })), ton);
    if (qua) throw Errors.conflict(`${heads.get(qua.itemId)!.sku} chỉ còn ${qua.have}, không đủ để xuất ${qua.asked}`, { code: 'STOCK_INSUFFICIENT', kho: dau.kho, item_id: qua.itemId, available: qua.have, need: qua.asked });
    const ref = `kiot.stock-issue:${ulidFrom(Date.now(), crypto.getRandomValues(new Uint8Array(10)))}`, date = today();
    await chenPhieuX(v.tx, v.t, { id: v.actor, name: ctx.actor.name ?? '' }, { ref, no: await ctx.documents.nextNumber('XDC', { date }), date, cn, kho: dau.kho, reason: i.reason_code, label: exportReasonLabel(i.reason_code), note: i.note }, lines);
    await tru(v, ref, dau.kho, 'adjust_out', lines.map((l) => ({ key: l.line_key, item: l.item_id, qty: l.qty_base })));
    return xong(ctx, v, ref, 'posted', ledger);
  },
});

export const xuatDcHuyAction = defineAction({
  id: 'kiot.stock-issue.cancel', title: 'Huỷ phiếu xuất điều chỉnh, cộng lại tồn', permission: 'kiot:xuat-dc-huy', ...ghi, expose: post('/huy'), input: z.object({ issue_ref: Ref, reason: z.string().trim().min(1, 'Nhập lý do huỷ').max(500) }),
  async handler(ctx, i) {
    const v = await viec(ctx), p = await loadPhieuX(v.tx, v.t, i.issue_ref, true), dau = { branch: p.chi_nhanh, kho: p.kho };
    assertSide(ctx.branchScope, dau);
    if (p.status === 'cancelled') throw Errors.conflict(`Phiếu ${p.issue_no} đã huỷ`, { code: 'ISSUE_STATE', status: p.status });
    const ledger = await khoLedger(v.tx, v.t, [dau]);
    await khoa(v, [p.kho], p.lines.map((l) => l.item_id));
    await cong(v, p.issue_ref, p.kho, 'adjust_out', p.lines.map((l) => ({ key: `huy:${l.line_key}`, item: l.item_id, qty: l.qty_base })));
    await sql`UPDATE kiot_xuat_dc SET status = 'cancelled', cancel_reason = ${i.reason}, cancelled_by = ${v.actor}, cancelled_at = now(), version = version + 1 WHERE tenant_id = ${v.t}::bigint AND id = ${p.id}::bigint`.execute(v.tx);
    return xong(ctx, v, p.issue_ref, 'cancelled', ledger);
  },
});
