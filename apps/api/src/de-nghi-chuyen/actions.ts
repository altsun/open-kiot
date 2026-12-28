// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 12:57 PM Johnny Chu - Chu Hoàng Anh] L4-DE-NGHI — lệnh: lập, sửa, huỷ (bên gửi); duyệt, từ chối (người duyệt toàn cửa hàng hoặc bên nhận).
//   Đề nghị không đụng tồn. Duyệt lập phiếu chuyển kho NHÁP trong cùng giao dịch, đứng tên người đề nghị; bên gửi duyệt xuất sau, tồn kiểm lại lúc đó (NT-KHO-013).
//   Kế toán phải ba bước (chuẩn bị, lập, ghi) vì hai module tách nhau; ở đây một giao dịch nên không có trạng thái "đang lập".
import { z } from 'zod';
import { sql } from 'kysely';
import { ulidFrom } from '@bizcity/contracts';
import { defineAction, type ActionContext, type ActionSideEffect } from '@bizcity/platform/core/actions';
import { Errors } from '@bizcity/platform/core/errors';
import { keepLines, overStock, requestDayBlocked, requestStepBlocked, type RequestStep } from '@open-kiot/retail-kernel';
import { loadItemHeads, type Tx } from '../ban-hang/nap.js';
import { lapPhieu, luuPhieu } from '../chuyen-kho/actions.js';
import { assertSide, loadDau, qty, type Dau } from '../chuyen-kho/nap.js';
import { chiNhanh, goiY, khoBanCua } from '../dinh-muc/nap.js';
import { today } from '../quy/nap.js';
import { ganLo } from '../ton-kho/lo-chon.js';
import { loXin } from '../ton-kho/lo-dong.js';
import { Cn, deNghiOut, PERM_DUYET, Ref } from './doc.js';
import { chenDeNghi, gui, lam, loadDeNghi, LY_DO, nhan, quyetDinh, suaDeNghi, xemDeNghi, type DauDN, type DeNghi, type DongDN } from './nap.js';

const QTY = z.string().regex(/^\d{1,14}(\.\d{1,4})?$/, 'Số lượng ≥ 0, tối đa 4 số lẻ, theo ĐVT nhỏ nhất'), REASON = LY_DO.map((r) => r.code) as [string, ...string[]];
const body = z.object({ to_chi_nhanh: Cn.optional(), to_kho: z.string().regex(/^[A-Z0-9_.-]{1,20}$/).optional().describe('Bỏ trống = kho bán của chi nhánh nhận; kho tổng phải nêu mã'),
  partner_code: z.string().trim().max(64).default(''), partner_name: z.string().trim().max(200).default(''), reason_code: z.enum(REASON).default(LY_DO[0].code), note: z.string().trim().max(1000).default(''),
  lines: z.array(z.object({ line_key: z.string().regex(/^[A-Za-z0-9_-]{1,40}$/), item_id: z.string().regex(/^[0-9A-HJKMNP-TV-Z]{26}$/).optional(), qty: QTY, note: z.string().trim().max(500).default(''), ...loXin })).max(500) });
const ref = z.object({ request_ref: Ref });

async function kiem(tx: Tx, t: string, from: Dau, i: z.infer<typeof body>): Promise<{ h: DauDN; lines: DongDN[] }> {
  if (i.to_chi_nhanh === undefined && !i.to_kho) throw Errors.validation('Vui lòng chọn chi nhánh nhận', { code: 'TO_REQUIRED' });
  const to = i.to_kho ? await loadDau(tx, t, i.to_kho, i.to_chi_nhanh, 'Kho nhận') : { branch: i.to_chi_nhanh!, kho: await khoBanCua(tx, t, i.to_chi_nhanh!) };
  if (to.branch === from.branch || to.kho === from.kho) throw Errors.validation('Chi nhánh nhận phải khác chi nhánh gửi', { code: 'TO_NOT_ALLOWED' });
  const xin = keepLines(i.lines.map((l) => ({ ...l, itemId: l.item_id })));
  if (!xin.length) throw Errors.validation('Đề nghị chưa có dòng hàng hợp lệ (mã và số lượng lớn hơn 0)', { code: 'NO_LINES' });
  if (new Set(xin.map((l) => l.line_key)).size !== xin.length) throw Errors.validation('Trùng khoá dòng', { code: 'LINE_DUPLICATE' });
  const ids = xin.map((l) => l.itemId), heads = await loadItemHeads(tx, t, ids, from.kho), ton = new Map((await goiY(tx, t, from.kho, { ids })).map((g) => [g.item_id, g.on_hand]));
  const lines = xin.map((l): DongDN => {
    const h = heads.get(l.itemId);
    if (!h) throw Errors.validation(`Dòng ${l.line_key}: mặt hàng không có hoặc đã ngừng dùng`, { code: 'ITEM_UNKNOWN', line_key: l.line_key });
    return { line_key: l.line_key, item_id: l.itemId, sku: h.sku, name: h.name, unit: h.units[0]!.unit, qty_base: qty(l.qty), stock_at: ton.get(l.itemId) ?? '0', note: l.note };
  });
  const qua = overStock(xin, ton);
  if (qua) throw Errors.validation(`Sản phẩm ${heads.get(qua.itemId)!.sku} chỉ còn ${qua.have}, không thể điều chuyển ${qua.asked}`, { code: 'OVER_STOCK', item_id: qua.itemId, have: qua.have, asked: qua.asked });
  return { h: { to, partner_code: i.partner_code, partner_name: i.partner_name, reason_code: i.reason_code, note: i.note }, lines: await ganLo(tx, t, from.kho, lines, new Map(xin.map((l) => [l.line_key, l]))) };
}
const tx = (ctx: ActionContext) => ctx.data.tx as unknown as Tx;
async function xong(ctx: ActionContext, r: string, event: string) {
  const p = await loadDeNghi(tx(ctx), ctx.tenant.id, r), version = await ctx.documents.saveVersion(r as never, xemDeNghi(p, null));
  if (version !== p.version) throw Errors.conflict('Phiên bản chứng từ lệch với đề nghị', { code: 'VERSION_MISMATCH' });
  await ctx.events.emit(`kiot.transfer-request.${event}`, { request_ref: r, request_no: p.request_no, version, doc_date: p.doc_date, status: p.status, from_branch: p.from_branch, from_kho: p.from_kho, to_branch: p.to_branch, to_kho: p.to_kho,
    transfer_ref: p.transfer_ref, reason: p.close_reason, lines: p.lines.map(({ line_key, item_id, sku, unit, qty_base }) => ({ line_key, item_id, sku, unit, qty_base })) }, { subject: r, version, dedupeKey: `${r}@${version}` });
  return xemDeNghi(p, ctx.branchScope);
}
async function mo(ctx: ActionContext, r: string, step: RequestStep): Promise<DeNghi> {
  const p = await loadDeNghi(tx(ctx), ctx.tenant.id, r, true), chan = requestStepBlocked(p.status, step), toanBo = !ctx.branchScope && ctx.can(PERM_DUYET);
  // sửa / huỷ là việc của bên gửi; duyệt / từ chối là việc của người duyệt toàn cửa hàng hoặc bên nhận
  if (step === 'change') assertSide(ctx.branchScope, gui(p));
  else if (!toanBo && !lam(ctx.branchScope, p.to_branch)) assertSide(ctx.branchScope, nhan(p));
  if (chan) throw Errors.conflict(chan, { code: 'REQUEST_STATE', status: p.status });
  const ngay = step === 'change' ? requestDayBlocked(p.doc_date, today(), toanBo) : null;
  if (ngay) throw Errors.conflict(ngay, { code: 'REQUEST_DAY' });
  return p;
}
const sideEffects: ActionSideEffect[] = ['documents'];
const ghi = { effect: 'write' as const, idempotency: 'required' as const, sideEffects, output: deNghiOut, evidence: { objectType: 'kiot.transfer-request', objectId: (_i: unknown, o: { request_ref: string }) => o.request_ref } };
const post = (path: string, status?: 201) => ({ http: { method: 'POST' as const, path: `/api/v1/kiot/de-nghi-chuyen${path}`, ...(status ? { status } : {}) }, mcp: false, ai: 'deny' as const });
const LAP = 'kiot:de-nghi-chuyen-lap' as const;

export const deNghiLapAction = defineAction({
  id: 'kiot.transfer-request.create', title: 'Lập đề nghị điều chuyển', permission: LAP, ...ghi, input: body.extend({ chi_nhanh: Cn.optional() }), expose: post('', 201),
  async handler(ctx, i) {
    const t = ctx.tenant.id, cn = await chiNhanh(tx(ctx), t, ctx.branchScope, i.chi_nhanh), from = { branch: cn, kho: await khoBanCua(tx(ctx), t, cn) }, { h, lines } = await kiem(tx(ctx), t, from, i);
    const r = `kiot.transfer-request:${ulidFrom(Date.now(), crypto.getRandomValues(new Uint8Array(10)))}`, date = today();
    await chenDeNghi(tx(ctx), t, { id: ctx.actor.id, name: ctx.actor.name ?? '' }, { ...h, ref: r, no: await ctx.documents.nextNumber('DNDC', { date }), date, from }, lines);
    return xong(ctx, r, 'submitted');
  },
});
export const deNghiSuaAction = defineAction({
  id: 'kiot.transfer-request.update', title: 'Sửa đề nghị điều chuyển đang chờ duyệt', permission: LAP, ...ghi, input: body.merge(ref).extend({ version: z.number().int().min(1) }), expose: post('/sua'),
  async handler(ctx, i) {
    const p = await mo(ctx, i.request_ref, 'change');
    if (p.version !== i.version) throw Errors.conflict(`Đề nghị ${p.request_no} vừa được người khác sửa: tải lại rồi sửa tiếp`, { code: 'VERSION_STALE', version: p.version });
    const { h, lines } = await kiem(tx(ctx), ctx.tenant.id, gui(p), i);
    await suaDeNghi(tx(ctx), ctx.tenant.id, p, h, lines);
    return xong(ctx, i.request_ref, 'submitted');
  },
});
export const deNghiHuyAction = defineAction({
  id: 'kiot.transfer-request.cancel', title: 'Huỷ đề nghị điều chuyển đang chờ duyệt', permission: LAP, ...ghi, input: ref.extend({ reason: z.string().trim().max(500).default('') }), expose: post('/huy'),
  async handler(ctx, i) {
    await quyetDinh(tx(ctx), ctx.tenant.id, await mo(ctx, i.request_ref, 'change'), ctx.actor.id, 'cancelled', { reason: i.reason });
    return xong(ctx, i.request_ref, 'cancelled');
  },
});
export const deNghiTuChoiAction = defineAction({
  id: 'kiot.transfer-request.reject', title: 'Từ chối đề nghị điều chuyển', permission: PERM_DUYET, ...ghi, input: ref.extend({ reason: z.string().trim().min(5, 'Nhập lý do từ chối (ít nhất 5 ký tự)').max(500) }), expose: post('/tu-choi'),
  async handler(ctx, i) {
    await quyetDinh(tx(ctx), ctx.tenant.id, await mo(ctx, i.request_ref, 'reject'), ctx.actor.id, 'rejected', { reason: i.reason });
    return xong(ctx, i.request_ref, 'rejected');
  },
});
export const deNghiDuyetAction = defineAction({
  id: 'kiot.transfer-request.approve', title: 'Duyệt đề nghị điều chuyển và lập phiếu chuyển kho nháp', permission: PERM_DUYET, ...ghi, expose: post('/duyet'),
  input: ref.extend({ lap_phieu: z.boolean().default(true).describe('false = chỉ duyệt, lập phiếu sau bằng chính lệnh này'), note: z.string().trim().max(500).default('') }),
  async handler(ctx, i) {
    const p = await mo(ctx, i.request_ref, 'approve'), t = ctx.tenant.id;
    if (!i.lap_phieu) {
      if (p.status === 'approved') return xemDeNghi(p, ctx.branchScope); // bấm lại: không ghi hai lần
      await quyetDinh(tx(ctx), t, p, ctx.actor.id, 'approved');
      return xong(ctx, i.request_ref, 'approved');
    }
    if (!ctx.can('kiot:chuyen-kho-lap')) throw Errors.forbidden('Cần quyền lập phiếu chuyển kho (kiot:chuyen-kho-lap) để duyệt và lập phiếu');
    const note = [`Theo đề nghị điều chuyển ${p.request_no}`, p.note, i.note].filter(Boolean).join(' · ').slice(0, 1000);
    const transferRef = await lapPhieu(ctx, { from: gui(p), to: nhan(p), note, by: p.created_by }, p.lines);
    await luuPhieu(ctx, transferRef);
    await quyetDinh(tx(ctx), t, p, ctx.actor.id, 'converted', { transferRef });
    return xong(ctx, i.request_ref, 'converted');
  },
});

/** [2026-12-28 02:17 AM Johnny Chu - Chu Hoàng Anh] L4-CHUYEN-LAI — dọn sạch đề nghị treo của chi nhánh. ADAPT open-pos@104b3075:functions/ajax/class-tgs-pos-ajax-po-request.php delete_all_requests: Open POS xoá hẳn mọi đề nghị bằng mật khẩu chung;
 *  Kiot huỷ các đề nghị đang chờ duyệt, còn nguyên phiếu, lý do, người huỷ. Đề nghị đã duyệt, đã lập phiếu thì giữ. */
export const deNghiHuyHetAction = defineAction({
  id: 'kiot.transfer-request.cancel-all', title: 'Huỷ mọi đề nghị điều chuyển đang chờ duyệt do chi nhánh lập', permission: PERM_DUYET, effect: 'write', idempotency: 'required', sideEffects,
  input: z.object({ chi_nhanh: Cn.optional(), reason: z.string().trim().min(5, 'Nhập lý do huỷ (ít nhất 5 ký tự)').max(500) }), output: z.object({ chi_nhanh: z.string(), cancelled: z.array(z.object({ request_ref: z.string(), request_no: z.string() })) }),
  expose: post('/huy-het'), evidence: { objectType: 'kiot.transfer-request', objectId: (_i, o) => o.chi_nhanh || '-' },
  async handler(ctx, i) {
    const t = ctx.tenant.id, cn = await chiNhanh(tx(ctx), t, ctx.branchScope, i.chi_nhanh), cancelled = [];
    const { rows } = await sql<{ r: string }>`SELECT request_ref AS r FROM kiot_de_nghi_chuyen WHERE tenant_id = ${t}::bigint AND from_branch = ${cn} AND status = 'pending' ORDER BY id FOR UPDATE`.execute(tx(ctx));
    for (const { r } of rows) {
      const p = await loadDeNghi(tx(ctx), t, r, true);
      await quyetDinh(tx(ctx), t, p, ctx.actor.id, 'cancelled', { reason: i.reason });
      await xong(ctx, r, 'cancelled');
      cancelled.push({ request_ref: r, request_no: p.request_no });
    }
    return { chi_nhanh: cn, cancelled };
  },
});
