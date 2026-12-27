// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 01:16 PM Johnny Chu - Chu Hoàng Anh] L4-TRA-THIEU — bên nhận xử lý phần không khớp: phiếu trả cho hàng đã nhận (nháp chuyển ngược, nối phiếu gốc), biên bản chênh lệch cho phần còn chờ.
//   Phần thiếu tiếp tục chờ; phần mềm không tự lập phiếu trả (open-ketoan@e387cf7f4 D048-8, phieu-chuyen-kho.ts returnTransfer, settleTransfer).
import { z } from 'zod';
import { Errors } from '@bizcity/platform/core/errors';
import { defineAction } from '@bizcity/platform/core/actions';
import { planReturn, planSettle, SETTLE_LABEL, statusOf, type SettleCause } from '@open-kiot/retail-kernel';
import { ghi, lapPhieu, luuPhieu, mo, post, rule, TransferRef, viec, xong } from './actions.js';
import { lapBienBan } from './ghi.js';
import { conTra, daNhan, dauGui, dauNhan, dongQty, thucNhan, veKhoGui } from './nap.js';

const Key = z.string().regex(/^[A-Za-z0-9_-]{1,40}$/), QTY = z.string().regex(/^\d{1,14}(\.\d{1,4})?$/, 'Số lượng ≥ 0, tối đa 4 số lẻ, theo ĐVT nhỏ nhất');
const CAUSE = z.enum(Object.keys(SETTLE_LABEL) as [SettleCause, ...SettleCause[]]);

export const chuyenKhoTraAction = defineAction({
  id: 'kiot.transfer.return', title: 'Lập phiếu trả hàng đã nhận về kho gửi', permission: 'kiot:chuyen-kho-nhan', ...ghi, expose: post('/tra', 201),
  input: z.object({ transfer_ref: TransferRef, lines: z.array(z.object({ line_key: Key, qty: QTY })).min(1).max(500), note: z.string().trim().max(500).default('') }),
  async handler(ctx, i) {
    const v = await viec(ctx), p = await mo(ctx, v, i.transfer_ref, 'return', dauNhan);
    const plan = rule(() => planReturn(dongQty(p), thucNhan(p), p.returns.filter(conTra).flatMap((r) => r.lines), i.lines.map((l) => ({ lineKey: l.line_key, qty: l.qty }))));
    const id = await lapPhieu(ctx, { from: dauNhan(p), to: dauGui(p), returnOf: p.transfer_ref, note: [`Trả hàng của phiếu ${p.transfer_no}`, i.note].filter(Boolean).join(' · ') },
      plan.map((q) => { const l = p.lines.find((x) => x.line_key === q.lineKey)!; return { line_key: l.line_key, item_id: l.item_id, sku: l.sku, name: l.name, unit: l.unit, qty_base: q.qty, note: '' }; }));
    return luuPhieu(ctx, id);
  },
});

export const chuyenKhoBienBanAction = defineAction({
  id: 'kiot.transfer.settle', title: 'Lập biên bản chênh lệch cho phần còn chờ nhận', permission: 'kiot:chuyen-kho-chenh-lech', ...ghi, expose: post('/bien-ban'),
  input: z.object({ transfer_ref: TransferRef, note: z.string().trim().min(5, 'Ghi rõ nội dung biên bản (ít nhất 5 ký tự)').max(500), lines: z.array(z.object({ line_key: Key, qty: QTY, cause: CAUSE })).min(1).max(500) }),
  async handler(ctx, i) {
    const v = await viec(ctx), p = await mo(ctx, v, i.transfer_ref, 'settle', dauNhan);
    const plan = rule(() => planSettle(dongQty(p), daNhan(p), veKhoGui(p), i.lines.map((l) => ({ lineKey: l.line_key, qty: l.qty, cause: l.cause }))));
    const n = await lapBienBan(v, p, plan, statusOf(dongQty(p), [...daNhan(p), ...plan]), i.note);
    return xong(ctx, v, i.transfer_ref, 'settled', 'in', { receipt: n, reason: i.note, settled_lines: plan.map((l) => ({ line_key: l.lineKey, qty: l.qty, cause: l.cause })) });
  },
});
