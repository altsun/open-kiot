// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 11:50 AM Johnny Chu - Chu Hoàng Anh] L4-CHUYEN-KHO — lệnh trên phiếu chuyển kho (KHO01 của open-ketoan mà màn Phiếu chuyển kho open-pos gọi).
//   Bên xuất: lập, sửa nháp, duyệt xuất, huỷ. Bên nhận: nhận (số thực nhận), bỏ nhận lần cuối, từ chối. Chi nhánh mỗi phía đọc từ phiếu, không từ lệnh.
//   Lập là xuất luôn; cùng chi nhánh thì nhận luôn (chuyển kho bán sang kho quà ở quầy). Khác chi nhánh mà xuất luôn đòi thêm quyền duyệt xuất.
//   Kiot ghi lượng và phát sự kiện; bút toán, giá vốn thuộc Kế toán.
import { z } from 'zod';
import { ulidFrom } from '@bizcity/contracts';
import { defineAction, type ActionContext, type ActionSideEffect } from '@bizcity/platform/core/actions';
import { Errors } from '@bizcity/platform/core/errors';
import { assertStep, planReceipt, shipBlockedFor, statusOf, TransferRuleError, type TransferStep } from '@open-kiot/retail-kernel';
import { asStockPolicy, STOCK_POLICY_KEY } from '../ban-hang/cai-dat.js';
import { loadItemHeads, type Tx } from '../ban-hang/nap.js';
import { today } from '../quy/nap.js';
import { ganLo } from '../ton-kho/lo-chon.js';
import { loXin } from '../ton-kho/lo-dong.js';
import { boNhanCuoi, chenPhieu, dong, lanConHieuLuc, nhan, suaNhap, xuat, type Viec } from './ghi.js';
import { assertSide, conTra, cungChiNhanh, daNhan, dauGui, dauNhan, dongQty, khoLedger, loadDau, loadPhieu, qty, viewPhieu, type Dau, type Dong, type Phieu } from './nap.js';
import { phieuOut } from './hinh.js';

export const TransferRef = z.string().regex(/^kiot\.transfer:[0-9A-HJKMNP-TV-Z]{26}$/);
const Kho = z.string().regex(/^[A-Z0-9_.-]{1,20}$/), Cn = z.string().regex(/^([A-Z0-9_.-]{1,20})?$/).optional(), Key = z.string().regex(/^[A-Za-z0-9_-]{1,40}$/);
const QTY = z.string().regex(/^\d{1,14}(\.\d{1,4})?$/, 'Số lượng ≥ 0, tối đa 4 số lẻ, theo ĐVT nhỏ nhất');
const body = z.object({ from_kho: Kho, from_branch: Cn, to_kho: Kho, to_branch: Cn, note: z.string().trim().max(1000).default(''),
  lines: z.array(z.object({ line_key: Key, item_id: z.string().regex(/^[0-9A-HJKMNP-TV-Z]{26}$/), qty: QTY, note: z.string().trim().max(500).default(''), ...loXin })).min(1).max(500) });
const ref = z.object({ transfer_ref: TransferRef });
const PERM_SHIP = 'kiot:chuyen-kho-duyet';

export const rule = <R>(f: () => R): R => {
  try { return f(); } catch (e) {
    if (e instanceof TransferRuleError) throw (e.kind === 'state' ? Errors.conflict : Errors.validation)(e.message, { code: e.code });
    throw e;
  }
};
export const viec = async (ctx: ActionContext): Promise<Viec> =>
  ({ tx: ctx.data.tx as unknown as Tx, t: ctx.tenant.id, actor: ctx.actor.id, policy: asStockPolicy(await ctx.settings.get(STOCK_POLICY_KEY)) });

export async function kiem(ctx: ActionContext, v: Viec, i: z.infer<typeof body>): Promise<{ from: Dau; to: Dau; lines: Dong[] }> {
  const from = await loadDau(v.tx, v.t, i.from_kho, i.from_branch, 'Kho xuất'), to = await loadDau(v.tx, v.t, i.to_kho, i.to_branch, 'Kho nhập');
  assertSide(ctx.branchScope, from);
  if (from.kho === to.kho) throw Errors.validation('Kho xuất và kho nhập phải khác nhau', { code: 'SAME_KHO' });
  const heads = await loadItemHeads(v.tx, v.t, i.lines.map((l) => l.item_id), from.kho), keys = new Set<string>();
  const lines = i.lines.map((l) => {
    const h = heads.get(l.item_id);
    if (!h) throw Errors.validation(`Dòng ${l.line_key}: mặt hàng không có hoặc đã ngừng dùng`, { code: 'ITEM_UNKNOWN', line_key: l.line_key });
    if (keys.has(l.line_key)) throw Errors.validation(`Trùng khoá dòng ${l.line_key}`, { code: 'LINE_DUPLICATE' });
    keys.add(l.line_key);
    if (qty(l.qty) === '0') throw Errors.validation(`Dòng ${h.sku}: số lượng phải lớn hơn 0`, { code: 'QTY_INVALID', line_key: l.line_key });
    return { line_key: l.line_key, item_id: l.item_id, sku: h.sku, name: h.name, unit: h.units[0]!.unit, qty_base: qty(l.qty), note: l.note };
  });
  return { from, to, lines: await ganLo(v.tx, v.t, from.kho, lines, new Map(i.lines.map((l) => [l.line_key, l]))) };
}

/** Lưu bản chứng từ; bước đổi tồn thì phát sự kiện cho Kế toán. */
export async function xong(ctx: ActionContext, v: Viec, transferRef: string, event: string | null, side: 'in' | 'out', extra: object = {}) {
  const p = await loadPhieu(v.tx, v.t, transferRef), view = viewPhieu(p, 'out');
  const version = await ctx.documents.saveVersion(transferRef as never, view);
  if (version !== p.version) throw Errors.conflict('Phiên bản chứng từ lệch với phiếu', { code: 'VERSION_MISMATCH' });
  if (event) {
    const ledger = await khoLedger(v.tx, v.t, [dauGui(p), dauNhan(p)]);
    await ctx.events.emit(`kiot.transfer.${event}`, { transfer_ref: transferRef, transfer_no: p.transfer_no, version, doc_date: p.doc_date, status: p.status, return_of: p.return_of, dot: p.dot, from_branch: p.from_branch, from_kho: p.from_kho,
      to_branch: p.to_branch, to_kho: p.to_kho, lines: view.lines.map(({ line_key, item_id, sku, unit, qty_base, received, settled, pending }) => ({ line_key, item_id, sku, unit, qty_base, received, settled, pending })), ...extra, ledger },
    { subject: transferRef, version, dedupeKey: `${transferRef}@${version}` });
  }
  return viewPhieu(p, side);
}
/** Khoá phiếu, kiểm phía được làm, một người ghi, trạng thái. */
export async function mo(ctx: ActionContext, v: Viec, transferRef: string, step: TransferStep, side: (p: Phieu) => Dau) {
  const p = await loadPhieu(v.tx, v.t, transferRef, true);
  assertSide(ctx.branchScope, side(p));
  rule(() => assertStep(p.status, step));
  if (step === 'edit' && p.return_of) throw Errors.conflict('Phiếu trả gắn với phiếu gốc: huỷ rồi lập lại từ phiếu gốc', { code: 'RETURN_LOCKED' });
  if (step !== 'edit') await khoLedger(v.tx, v.t, [dauGui(p), dauNhan(p)]);
  return p;
}
const evidence = { objectType: 'kiot.transfer', objectId: (_i: unknown, o: { transfer_ref: string }) => o.transfer_ref };
const sideEffects: ActionSideEffect[] = ['documents'];
export const ghi = { effect: 'write' as const, idempotency: 'required' as const, sideEffects, output: phieuOut, evidence };
export const post = (path: string, status?: 201) => ({ http: { method: 'POST' as const, path: `/api/v1/kiot/chuyen-kho${path}`, ...(status ? { status } : {}) }, mcp: false, ai: 'deny' as const });

/** Xuất, và nhận luôn khi hai kho cùng chi nhánh. Mỗi bước một phiên bản chứng từ, một sự kiện. */
export async function xuatPhieu(ctx: ActionContext, v: Viec, transferRef: string, moi: boolean) {
  const p = await loadPhieu(v.tx, v.t, transferRef, true);
  await khoLedger(v.tx, v.t, [dauGui(p), dauNhan(p)]);
  await xuat(v, p, moi);
  await xong(ctx, v, transferRef, 'shipped', 'out');
  if (!cungChiNhanh(dauGui(p), dauNhan(p))) return;
  const n = await nhan(v, p, planReceipt(dongQty(p), [], []), 'received', '');
  await xong(ctx, v, transferRef, 'received', 'in', { receipt: n });
}

/** [2026-12-27 01:00 PM Johnny Chu - Chu Hoàng Anh] L4-DE-NGHI — chèn phiếu nháp, chưa lưu bản chứng từ. `by`: phiếu đứng tên người khác (người đề nghị), để người duyệt đề nghị không thành người lập phiếu. */
export async function lapPhieu(ctx: ActionContext, h: { from: Dau; to: Dau; note: string; by?: string; returnOf?: string }, lines: Dong[]): Promise<string> {
  const v = await viec(ctx), date = today(), id = `kiot.transfer:${ulidFrom(Date.now(), crypto.getRandomValues(new Uint8Array(10)))}`;
  await chenPhieu({ ...v, actor: h.by ?? v.actor }, { ref: id, no: await ctx.documents.nextNumber('CK', { date }), date, from: h.from, to: h.to, note: h.note, ...(h.returnOf ? { returnOf: h.returnOf } : {}) }, lines);
  return id;
}
export const luuPhieu = async (ctx: ActionContext, transferRef: string) => xong(ctx, await viec(ctx), transferRef, null, 'out');

export const chuyenKhoLapAction = defineAction({
  id: 'kiot.transfer.create', title: 'Lập phiếu chuyển kho (mặc định xuất luôn)', permission: 'kiot:chuyen-kho-lap', ...ghi,
  input: body.extend({ mode: z.enum(['ship', 'draft']).default('ship') }), expose: post('', 201),
  async handler(ctx, i) {
    const v = await viec(ctx), { from, to, lines } = await kiem(ctx, v, i);
    if (i.mode === 'ship' && !cungChiNhanh(from, to) && !ctx.can(PERM_SHIP)) throw Errors.forbidden(`Không có quyền "Duyệt xuất" (${PERM_SHIP}). Lưu nháp rồi nhờ người có quyền duyệt xuất`);
    const id = await lapPhieu(ctx, { from, to, note: i.note }, lines);
    if (i.mode === 'draft') return xong(ctx, v, id, null, 'out');
    await xuatPhieu(ctx, v, id, true);
    return viewPhieu(await loadPhieu(v.tx, v.t, id), 'out');
  },
});

export const chuyenKhoSuaAction = defineAction({
  id: 'kiot.transfer.update', title: 'Sửa phiếu chuyển kho nháp', permission: 'kiot:chuyen-kho-lap', ...ghi,
  input: body.extend({ transfer_ref: TransferRef, version: z.number().int().min(1) }), expose: post('/sua'),
  async handler(ctx, i) {
    const v = await viec(ctx), p = await mo(ctx, v, i.transfer_ref, 'edit', dauGui);
    if (p.version !== i.version) throw Errors.conflict('Phiếu vừa được sửa ở nơi khác, tải lại rồi sửa tiếp.', { code: 'VERSION_STALE', version: p.version });
    const { from, to, lines } = await kiem(ctx, v, i);
    await suaNhap(v, p, { from, to, note: i.note }, lines);
    return xong(ctx, v, i.transfer_ref, null, 'out');
  },
});

export const chuyenKhoXuatAction = defineAction({
  id: 'kiot.transfer.ship', title: 'Duyệt xuất phiếu chuyển kho nháp', permission: PERM_SHIP, ...ghi, input: ref, expose: post('/duyet-xuat'),
  async handler(ctx, i) {
    const v = await viec(ctx), p = await mo(ctx, v, i.transfer_ref, 'ship', dauGui), chan = shipBlockedFor({ createdBy: p.created_by, editedBy: p.edited_by }, ctx.actor.id);
    if (chan) throw Errors.forbidden(chan);
    await xuatPhieu(ctx, v, i.transfer_ref, false);
    return viewPhieu(await loadPhieu(v.tx, v.t, i.transfer_ref), 'out');
  },
});

export const chuyenKhoNhanAction = defineAction({
  id: 'kiot.transfer.receive', title: 'Nhận hàng chuyển kho theo số thực nhận', permission: 'kiot:chuyen-kho-nhan', ...ghi, expose: post('/nhan'),
  input: ref.extend({ lines: z.array(z.object({ line_key: Key, qty: QTY })).max(500).default([]).describe('Dòng không gửi = nhận hết phần còn chờ'), note: z.string().trim().max(500).default('') }),
  async handler(ctx, i) {
    const v = await viec(ctx), p = await mo(ctx, v, i.transfer_ref, 'receive', dauNhan);
    const plan = rule(() => planReceipt(dongQty(p), daNhan(p), i.lines.map((l) => ({ lineKey: l.line_key, qty: l.qty }))));
    const n = await nhan(v, p, plan, statusOf(dongQty(p), [...daNhan(p), ...plan]), i.note);
    return xong(ctx, v, i.transfer_ref, 'received', 'in', { receipt: n, received_lines: plan.map((l) => ({ line_key: l.lineKey, qty: l.qty })) });
  },
});

/** [2026-12-27 01:16 PM Johnny Chu - Chu Hoàng Anh] L4-TRA-THIEU — gỡ lần nhận hay huỷ phiếu gốc: phiếu trả đã xuất thì chặn, phiếu trả nháp huỷ theo. */
async function donPhieuTra(ctx: ActionContext, v: Viec, p: Phieu, why: string) {
  const con = p.returns.filter(conTra), xuat = con.filter((r) => r.status !== 'draft');
  if (xuat.length) throw Errors.conflict(`Phiếu trả ${xuat.map((r) => r.transfer_no).join(', ')} đã duyệt xuất: huỷ phiếu trả trước rồi mới sửa phiếu ${p.transfer_no}`, { code: 'RETURN_SHIPPED' });
  for (const r of con) { await dong(v, await loadPhieu(v.tx, v.t, r.transfer_ref, true), 'cancelled', why); await xong(ctx, v, r.transfer_ref, null, 'out'); }
}

export const chuyenKhoBoNhanAction = defineAction({
  id: 'kiot.transfer.unreceive', title: 'Bỏ lần nhận hoặc biên bản cuối của phiếu chuyển kho', permission: 'kiot:chuyen-kho-nhan', ...ghi, input: ref, expose: post('/bo-nhan'),
  async handler(ctx, i) {
    const v = await viec(ctx), p = await mo(ctx, v, i.transfer_ref, 'unreceive', dauNhan), cuoi = lanConHieuLuc(p)[0]!, bienBan = !!p.receipts.find((r) => r.n === cuoi)!.cause;
    if (!bienBan) await donPhieuTra(ctx, v, p, `Phiếu ${p.transfer_no} bỏ nhận`); // biên bản không đụng hàng đã nhận nên không đụng phiếu trả
    const n = await boNhanCuoi(v, p, (left) => statusOf(dongQty(p), left));
    return xong(ctx, v, i.transfer_ref, 'unreceived', 'in', { receipt: n, kind: bienBan ? 'settlement' : 'receipt' });
  },
});

const lyDo = ref.extend({ reason: z.string().trim().max(500).default('') });
export const chuyenKhoTuChoiAction = defineAction({
  id: 'kiot.transfer.reject', title: 'Từ chối nhận: hàng trả về tồn bên gửi', permission: 'kiot:chuyen-kho-nhan', ...ghi, input: lyDo, expose: post('/tu-choi'),
  async handler(ctx, i) {
    const v = await viec(ctx), p = await mo(ctx, v, i.transfer_ref, 'reject', dauNhan);
    await dong(v, p, 'rejected', i.reason);
    return xong(ctx, v, i.transfer_ref, 'rejected', 'in', { reason: i.reason });
  },
});

export const chuyenKhoHuyAction = defineAction({
  id: 'kiot.transfer.cancel', title: 'Huỷ phiếu chuyển kho: đảo mọi lần nhận và đầu xuất', permission: 'kiot:chuyen-kho-huy', ...ghi, input: lyDo, expose: post('/huy'),
  async handler(ctx, i) {
    const v = await viec(ctx), p = await mo(ctx, v, i.transfer_ref, 'cancel', dauGui);
    await donPhieuTra(ctx, v, p, `Phiếu ${p.transfer_no} đã huỷ`);
    await dong(v, p, 'cancelled', i.reason);
    return xong(ctx, v, i.transfer_ref, p.status === 'draft' ? null : 'cancelled', 'out', { reason: i.reason });
  },
});
