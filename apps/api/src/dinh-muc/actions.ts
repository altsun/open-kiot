// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 12:42 PM Johnny Chu - Chu Hoàng Anh] L4-DINH-MUC — lệnh trên phiếu đăng ký định mức tồn: lập, sửa, duyệt (ghi định mức), huỷ, gắn mã cho hàng mới.
//   Chi nhánh đăng ký, công ty duyệt: người bị giới hạn chi nhánh không duyệt được (open-pos: chỉ kho quản lý đổi trạng thái phiếu; React: máy bán không duyệt).
//   Định mức là số vận hành, không phải bút toán; Kế toán / mua hàng nhận sự kiện khi phiếu gửi duyệt và khi định mức đổi.
import { z } from 'zod';
import { ulidFrom } from '@bizcity/contracts';
import { defineAction, type ActionContext, type ActionSideEffect } from '@bizcity/platform/core/actions';
import { Errors } from '@bizcity/platform/core/errors';
import { maxStepBlocked, sameQty, type MaxStep } from '@open-kiot/retail-kernel';
import { loadItemHeads, type Tx } from '../ban-hang/nap.js';
import { assertSide, qty } from '../chuyen-kho/nap.js';
import { today } from '../quy/nap.js';
import { Cn, PERM_DUYET, phieuOut, Ref } from './doc.js';
import { apDung, chen, chot, dong, ganMa, sua, type DongGhi, type Muc, type Viec } from './ghi.js';
import { chiNhanh, goiY, khoBan, loadPhieuDM, xemPhieuDM, type PhieuDM } from './nap.js';

const Item = z.string().regex(/^[0-9A-HJKMNP-TV-Z]{26}$/), Key = z.string().regex(/^[A-Za-z0-9_-]{1,40}$/), QTY = z.string().regex(/^\d{1,14}(\.\d{1,4})?$/, 'Định mức ≥ 0, tối đa 4 số lẻ, theo ĐVT nhỏ nhất');
const body = z.object({ kind: z.enum(['existing', 'new_item']), chi_nhanh: Cn.optional(), title: z.string().trim().max(200).default(''), note: z.string().trim().max(1000).default(''), submit: z.boolean().default(true),
  lines: z.array(z.object({ line_key: Key, item_id: Item.optional(), name: z.string().trim().max(300).default(''), unit: z.string().trim().max(32).default(''), pack: QTY.optional(), ncc_sku: z.string().trim().max(64).default(''),
    note: z.string().trim().max(300).default(''), max: QTY.optional().describe('Định mức đề nghị cho chính chi nhánh lập phiếu'),
    cells: z.array(z.object({ chi_nhanh: Cn, max: QTY })).max(200).default([]).describe('Chỉ phiếu hàng mới: định mức từng chi nhánh') })).min(1).max(1000) });
const viec = (ctx: ActionContext): Viec => ({ tx: ctx.data.tx as unknown as Tx, t: ctx.tenant.id, actor: ctx.actor.id });

async function dongCua(ctx: ActionContext, v: Viec, cn: string, i: z.infer<typeof body>): Promise<DongGhi[]> {
  const kho = await khoBan(v.tx, v.t), keys = new Set<string>(), items = new Set<string>(), ids = i.lines.flatMap((l) => (l.item_id ? [l.item_id] : []));
  const cua = (c: string) => { const k = kho.get(c); if (!k) throw Errors.validation(`Chi nhánh ${c} chưa có kho bán`, { code: 'BRANCH_NO_KHO', chi_nhanh: c }); return k; };
  const heads = await loadItemHeads(v.tx, v.t, ids, cua(cn)), nay = new Map((ids.length ? await goiY(v.tx, v.t, cua(cn), { ids }) : []).map((g) => [g.item_id, g]));
  const lines = i.lines.map((l): DongGhi => {
    const sai = (msg: string, code: string) => Errors.validation(`Dòng ${l.name || l.line_key}: ${msg}`, { code, line_key: l.line_key });
    if (keys.has(l.line_key)) throw sai('trùng khoá dòng', 'LINE_DUPLICATE');
    keys.add(l.line_key);
    const h = l.item_id ? heads.get(l.item_id) : undefined, g = l.item_id ? nay.get(l.item_id) : undefined;
    if (l.item_id && !h) throw sai('mặt hàng không có hoặc đã ngừng dùng', 'ITEM_UNKNOWN');
    if (l.item_id && items.has(l.item_id)) throw sai(`mã ${h!.sku} có hai dòng`, 'ITEM_DUPLICATE');
    if (l.item_id) items.add(l.item_id);
    if (i.kind === 'existing' && !h) throw sai('chưa có mã, hàng chưa có mã thì lập phiếu hàng mới', 'ITEM_REQUIRED');
    if (i.kind === 'existing' && l.cells.length) throw sai('phiếu hàng có sẵn chỉ đăng ký cho chi nhánh của phiếu', 'CELLS_NOT_ALLOWED');
    if (!h && !l.name) throw sai('thiếu tên hàng', 'NAME_REQUIRED');
    if (l.pack !== undefined && qty(l.pack) === '0') throw sai('quy cách phải lớn hơn 0', 'PACK_INVALID');
    const cells = [...(l.max === undefined ? [] : [{ chi_nhanh: cn, max: l.max }]), ...l.cells];
    if (!cells.length) throw sai('thiếu định mức đề nghị', 'MAX_REQUIRED');
    if (new Set(cells.map((c) => c.chi_nhanh)).size !== cells.length) throw sai('một chi nhánh có hai số', 'CELL_DUPLICATE');
    for (const c of cells) assertSide(ctx.branchScope, { branch: c.chi_nhanh, kho: '' });
    return { line_key: l.line_key, item_id: l.item_id ?? null, sku: h?.sku ?? '', name: h?.name ?? l.name, unit: h?.units[0]!.unit ?? l.unit, pack: l.pack ?? null, ncc_sku: l.ncc_sku, note: l.note,
      current_max: g ? g.current_max ?? '0' : null, avg_per_day: g?.avg_per_day ?? null, suggested_max: g?.suggested_max ?? null, cells: cells.map((c) => ({ chi_nhanh: c.chi_nhanh, kho: cua(c.chi_nhanh), max: qty(c.max) })) };
  });
  // Hàng có sẵn: dòng giữ nguyên định mức thì bỏ qua (open-pos existingPayload, normalize_items).
  const doi = i.kind === 'new_item' ? lines : lines.filter((l) => !sameQty(l.cells[0]!.max, l.current_max!));
  if (!doi.length) throw Errors.validation('Chưa có dòng nào có định mức đề nghị khác định mức hiện tại', { code: 'NOTHING_CHANGED' });
  return doi;
}

async function xong(ctx: ActionContext, v: Viec, ref: string, event: string | null, levels: Muc[] = []) {
  const p = await loadPhieuDM(v.tx, v.t, ref), version = await ctx.documents.saveVersion(ref as never, xemPhieuDM(p, null));
  if (version !== p.version) throw Errors.conflict('Phiên bản chứng từ lệch với phiếu', { code: 'VERSION_MISMATCH' });
  if (event) await ctx.events.emit(`kiot.stock-max.${event}`, { doc_ref: ref, doc_no: p.doc_no, version, kind: p.kind, chi_nhanh: p.chi_nhanh, status: p.status, levels,
    lines: p.lines.map((l) => ({ line_key: l.line_key, item_id: l.item_id, sku: l.sku, name: l.name, cells: l.cells.map((o) => ({ chi_nhanh: o.chi_nhanh, kho: o.kho, max: o.final_max ?? o.proposed_max, applied: o.applied })) })) },
  { subject: ref, version, dedupeKey: `${ref}@${version}` });
  return xemPhieuDM(p, ctx.branchScope);
}
async function mo(ctx: ActionContext, v: Viec, ref: string, step: MaxStep): Promise<PhieuDM> {
  const p = await loadPhieuDM(v.tx, v.t, ref, true), chan = maxStepBlocked(p.status, step);
  assertSide(ctx.branchScope, { branch: p.chi_nhanh, kho: '' });
  if (chan) throw Errors.conflict(chan, { code: 'REQUEST_STATE', status: p.status });
  return p;
}
const congTy = (ctx: ActionContext, viecGi: string) => {
  if (ctx.branchScope || !ctx.can(PERM_DUYET)) throw Errors.forbidden(`Chỉ người quản lý toàn cửa hàng có quyền "Duyệt định mức tồn" mới ${viecGi} (${PERM_DUYET})`);
};
const sideEffects: ActionSideEffect[] = ['documents'];
const ghi = { effect: 'write' as const, idempotency: 'required' as const, sideEffects, output: phieuOut, evidence: { objectType: 'kiot.stock-max', objectId: (_i: unknown, o: { doc_ref: string }) => o.doc_ref } };
const post = (path: string, status?: 201) => ({ http: { method: 'POST' as const, path: `/api/v1/kiot/ton-max/${path}`, ...(status ? { status } : {}) }, mcp: false, ai: 'deny' as const });
const LAP = 'kiot:ton-max-lap' as const, ref = z.object({ doc_ref: Ref }), ver = ref.extend({ version: z.number().int().min(1) });
const cu = (p: PhieuDM, version: number) => { if (p.version !== version) throw Errors.conflict('Phiếu vừa được sửa ở nơi khác, tải lại rồi làm tiếp.', { code: 'VERSION_STALE', version: p.version }); };

export const dinhMucLapAction = defineAction({
  id: 'kiot.stock-max.create', title: 'Lập phiếu đăng ký định mức tồn', permission: LAP, ...ghi, input: body, expose: post('phieu', 201),
  async handler(ctx, i) {
    const v = viec(ctx), cn = await chiNhanh(v.tx, v.t, ctx.branchScope, i.chi_nhanh), date = today(), id = `kiot.stock-max:${ulidFrom(Date.now(), crypto.getRandomValues(new Uint8Array(10)))}`;
    const lines = await dongCua(ctx, v, cn, i);
    await chen(v, { ref: id, no: await ctx.documents.nextNumber('DKM', { date }), kind: i.kind, cn, status: i.submit ? 'submitted' : 'draft', title: i.title || `Đăng ký định mức tồn ${date}`, note: i.note }, lines);
    return xong(ctx, v, id, i.submit ? 'submitted' : null);
  },
});
export const dinhMucSuaAction = defineAction({
  id: 'kiot.stock-max.update', title: 'Sửa phiếu đăng ký định mức chưa duyệt', permission: LAP, ...ghi, input: body.omit({ kind: true, chi_nhanh: true }).merge(ver), expose: post('sua'),
  async handler(ctx, i) {
    const v = viec(ctx), p = await mo(ctx, v, i.doc_ref, 'edit');
    cu(p, i.version);
    await sua(v, p, { status: i.submit ? 'submitted' : 'draft', title: i.title || p.title, note: i.note }, await dongCua(ctx, v, p.chi_nhanh, { ...i, kind: p.kind }));
    return xong(ctx, v, i.doc_ref, i.submit ? 'submitted' : null);
  },
});
export const dinhMucDuyetAction = defineAction({
  id: 'kiot.stock-max.approve', title: 'Duyệt phiếu và ghi định mức tồn', permission: PERM_DUYET, ...ghi, expose: post('duyet'),
  input: ver.extend({ review_note: z.string().trim().max(1000).default(''), cells: z.array(z.object({ line_key: Key, chi_nhanh: Cn, max: QTY })).max(5000).default([]).describe('Số chốt khác số đề nghị') }),
  async handler(ctx, i) {
    const v = viec(ctx);
    congTy(ctx, 'duyệt được');
    const p = await mo(ctx, v, i.doc_ref, 'approve');
    cu(p, i.version);
    await chot(v, p, i.review_note, i.cells);
    return xong(ctx, v, i.doc_ref, 'approved', await apDung(v, await loadPhieuDM(v.tx, v.t, i.doc_ref)));
  },
});
export const dinhMucHuyAction = defineAction({
  id: 'kiot.stock-max.cancel', title: 'Huỷ phiếu đăng ký định mức chưa duyệt', permission: LAP, ...ghi, input: ref.extend({ reason: z.string().trim().max(1000).default('') }), expose: post('huy'),
  async handler(ctx, i) {
    const v = viec(ctx), p = await mo(ctx, v, i.doc_ref, 'cancel');
    if (p.status === 'submitted') congTy(ctx, 'huỷ được phiếu đã gửi duyệt');
    await dong(v, p, i.reason);
    return xong(ctx, v, i.doc_ref, p.status === 'submitted' ? 'cancelled' : null);
  },
});
export const dinhMucGanMaAction = defineAction({
  id: 'kiot.stock-max.link', title: 'Gắn mã cho hàng mới trong phiếu; phiếu đã duyệt thì ghi định mức luôn', permission: PERM_DUYET, ...ghi, input: ref.extend({ line_key: Key, item_id: Item }), expose: post('gan-ma'),
  async handler(ctx, i) {
    const v = viec(ctx);
    congTy(ctx, 'gắn mã được');
    const p = await mo(ctx, v, i.doc_ref, 'link'), l = p.lines.find((x) => x.line_key === i.line_key), h = (await loadItemHeads(v.tx, v.t, [i.item_id], '')).get(i.item_id);
    if (!l) throw Errors.notFound(`dòng ${i.line_key}`);
    if (!h) throw Errors.validation('Mặt hàng không có hoặc đã ngừng dùng', { code: 'ITEM_UNKNOWN' });
    if (l.cells.some((o) => o.applied)) throw Errors.conflict('Dòng đã ghi định mức, không đổi mã', { code: 'REQUEST_STATE' });
    if (p.lines.some((x) => x !== l && x.item_id === i.item_id)) throw Errors.validation(`Mã ${h.sku} đã có ở dòng khác`, { code: 'ITEM_DUPLICATE' });
    await ganMa(v, p, i.line_key, { itemId: h.itemId, sku: h.sku, unit: h.units[0]!.unit });
    return p.status === 'approved' ? xong(ctx, v, i.doc_ref, 'approved', await apDung(v, await loadPhieuDM(v.tx, v.t, i.doc_ref))) : xong(ctx, v, i.doc_ref, null);
  },
});
