// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 10:37 AM Johnny Chu - Chu Hoàng Anh] POS-TR — trả hàng tại quầy (OpenPOS hộp "Hoàn hàng" + tgs_pos_prepare/commit_return_order;
//   máy chủ thật ở open-ketoan modules/pos returns). Luật tiền + hạn + quà ở retail-kernel computeReturn (thuần, có vector).
//   kiot.return.prepare: dòng còn trả được của một đơn + hạn trả (chỉ đọc).
//   kiot.return.create: ghi MỘT giao dịch — khoá đơn gốc (hai người trả cùng đơn ⇒ lần lượt), phiếu + dòng (chỉ thêm), hàng về kho quầy nhận trả,
//   đơn gốc đổi trạng thái, phản chiếu chứng từ, sự kiện kiot.return.created. Gửi lại cùng khoá ⇒ cùng phiếu (lõi).
//   kiot.return.list: phiếu trả theo khoảng ngày.
//   Chưa làm (BACKLOG): đổi hàng (đối trừ), tình trạng hàng lỗi ⇒ kho hàng trả lại, yêu cầu duyệt trả quá hạn hai bước, khác cửa hàng cùng MST,
//   chặn đơn đã xuất hoá đơn có MST, quà theo chương trình khuyến mại, hoá đơn điều chỉnh, phiếu chi trả tiền.
import { z } from 'zod';
import { sql } from 'kysely';
import { ulidFrom } from '@bizcity/contracts';
import { defineAction, type ActionContext } from '@bizcity/platform/core/actions';
import { Errors } from '@bizcity/platform/core/errors';
import { documentSpine } from '@bizcity/platform/core/document-spine';
import { capabilitiesOf, computeReturn, returnDeadline, returnableLines, daysSince, ReturnRuleError } from '@open-kiot/retail-kernel';
import { RETURN_DOC_TYPE, SALE_DOC_TYPE, returnDocRef } from '@open-kiot/module-ban-hang';
import { assertCounterStaff, loadQuay, quayBranch, type Tx } from '../ban-hang/nap.js';
import { cutoverAt } from '../ban-hang/cai-dat.js';
import { loadLines, loadSale, returnDays, type SaleRow } from '../ban-hang/tra-hang-nap.js';
import { openCaOf, requireShift } from './ca.js';

const DEC = z.string().regex(/^\d+(\.\d+)?$/, 'Số thập phân dạng chuỗi, không âm');
const SALE_NO = z.string().regex(/^[A-Z0-9_.-]{1,40}$/);
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date());

const notReturnable = (s: SaleRow) => {
  if (s.sale_status === 'voided') throw Errors.conflict(`Đơn ${s.sale_no} đã huỷ, không trả hàng được`, { code: 'SALE_NOT_RETURNABLE', status: s.sale_status });
};

const lineOut = z.object({ line_key: z.string(), item_id: z.string(), is_gift: z.boolean(), sold_qty: z.string(), returned_qty: z.string(), returnable_qty: z.string(),
  line_total: z.string(), refunded_amount: z.string() });

export const returnPrepareAction = defineAction({
  id: 'kiot.return.prepare', title: 'Xem dòng còn trả được của đơn',
  permission: 'kiot:ban-hang-xem', effect: 'read', idempotency: 'natural',
  input: z.object({ sale_no: SALE_NO }),
  output: z.object({ sale_no: z.string(), business_date: z.string(), sale_status: z.string(), days: z.number(), deadline: z.string(), late: z.boolean(), lines: z.array(lineOut) }),
  expose: { http: { method: 'GET', path: '/api/v1/kiot/tra-hang/chuan-bi' }, mcp: true, ai: 'read' },
  async handler(ctx, input) {
    const tx = ctx.data.tx as unknown as Tx;
    const s = await loadSale(tx, ctx.tenant.id, input.sale_no, false);
    const { sold, done } = await loadLines(tx, ctx.tenant.id, s.id);
    const days = await returnDays(tx as never, ctx.tenant.id);
    return {
      sale_no: s.sale_no, business_date: s.business_date, sale_status: s.sale_status, days,
      deadline: returnDeadline(s.business_date, days), late: daysSince(s.business_date, today()) > days,
      lines: returnableLines(sold, done).map((l) => ({ line_key: l.lineKey, item_id: l.itemId, is_gift: l.isGift, sold_qty: l.soldQty, returned_qty: l.returnedQty,
        returnable_qty: l.returnableQty, line_total: l.lineTotal, refunded_amount: l.refundedAmount })),
    };
  },
});

const createIn = z.object({
  quay: z.string().regex(/^[A-Z0-9_.-]{1,20}$/),
  sale_no: SALE_NO,
  lines: z.array(z.object({ line_key: z.string().regex(/^[A-Za-z0-9_.-]{1,64}$/), qty: DEC })).min(1).max(200),
  reason: z.string().max(500),
  note: z.string().max(500).optional(),
  refund_method: z.enum(['TM', 'CK']).default('TM'),
  /** Trả quá hạn: người có kiot:tra-hang-duyet ghi lý do duyệt (≥ 3 ký tự). */
  approval_note: z.string().max(500).optional(),
});
const createOut = z.object({
  return_id: z.string(), return_no: z.string(), sale_no: z.string(), business_date: z.string(), quay: z.string(), refund_method: z.string(),
  before_tax: z.string(), tax: z.string(), total: z.string(), late: z.boolean(), deadline: z.string(), sale_status: z.string(), version: z.number(),
  lines: z.array(z.object({ line_key: z.string(), item_id: z.string(), qty: z.string(), refund: z.string(), net: z.string(), tax: z.string(), is_gift: z.boolean() })),
});

export const returnCreateAction = defineAction({
  id: 'kiot.return.create', title: 'Lập phiếu trả hàng, hoàn tiền',
  permission: 'kiot:tra-hang-lap', effect: 'write', idempotency: 'required', sideEffects: ['documents'],
  input: createIn, output: createOut,
  expose: { http: { method: 'POST', path: '/api/v1/kiot/tra-hang', status: 201 }, mcp: false, ai: 'deny' },
  branchOf: (ctx, input) => quayBranch(ctx.data.tx as unknown as Tx, ctx.tenant.id, input.quay),
  evidence: { objectType: RETURN_DOC_TYPE, objectId: (_i, o) => o.return_id },
  async handler(ctx: ActionContext, input) {
    const tx = ctx.data.tx as unknown as Tx;
    const t = ctx.tenant.id;
    const quay = await loadQuay(tx, t, input.quay);
    await assertCounterStaff(tx, t, quay.code, ctx.actor.id);
    const cutover = (await cutoverAt(tx as never, t, quay.id)).state;
    if (!capabilitiesOf(cutover).sell) {
      throw Errors.conflict(`Quầy ${quay.code} đang ở trạng thái chuyển đổi "${cutover}": trả hàng làm ở Open POS`, { code: 'CUTOVER_NO_SELL', state: cutover, quay: quay.code });
    }
    if (await requireShift(tx as never, t) && !(await openCaOf(tx, t, quay.id))) {
      throw Errors.conflict(`Quầy ${quay.code} chưa mở ca — mở ca rồi mới trả hàng`, { code: 'SHIFT_REQUIRED', quay: quay.code });
    }
    const s = await loadSale(tx, t, input.sale_no, true); // khoá đơn gốc: hai phiếu trả cùng đơn ghi lần lượt, không trả vượt
    notReturnable(s);
    const { rows, sold, done } = await loadLines(tx, t, s.id);
    const days = await returnDays(tx as never, t);
    const late = daysSince(s.business_date, today()) > days;
    const approvalNote = input.approval_note?.trim() ?? '';
    if (late && !ctx.can('kiot:tra-hang-duyet')) {
      throw Errors.validation(`Quá hạn trả (hạn cuối ${returnDeadline(s.business_date, days)}): cần người có quyền duyệt trả quá hạn`,
        { code: 'RETURN_EXPIRED', deadline: returnDeadline(s.business_date, days), hint: 'Nhờ quản lý (quyền kiot:tra-hang-duyet) lập phiếu kèm lý do duyệt' });
    }
    if (late && approvalNote.length < 3) throw Errors.validation('Trả quá hạn: ghi lý do duyệt (approval_note)', { code: 'RETURN_APPROVAL_NOTE' });
    let r;
    try {
      r = computeReturn({ lines: sold, done, request: input.lines.map((l) => ({ lineKey: l.line_key, qty: l.qty })), reason: input.reason,
        businessDate: s.business_date, today: today(), days, approved: late });
    } catch (e) {
      if (e instanceof ReturnRuleError) throw Errors.validation(e.message, { code: e.code, ...e.details });
      throw e;
    }
    const businessDate = today();
    const key = ulidFrom(Date.now(), crypto.getRandomValues(new Uint8Array(10)));
    const docRef = returnDocRef(key);
    const returnNo = await ctx.documents.nextNumber('TH', { date: businessDate });
    const ins = await sql<{ id: string }>`
      INSERT INTO kiot_return (tenant_id, doc_ref, return_no, sale_id, quay_id, business_date, reason, note, refund_method, before_tax, tax, total, late,
                               approved_by, approval_note, created_by)
      VALUES (${t}::bigint, ${docRef}, ${returnNo}, ${s.id}::bigint, ${quay.id}::bigint, ${businessDate}::date, ${input.reason.trim()}, ${input.note ?? ''},
              ${input.refund_method}, ${r.net}::numeric, ${r.tax}::numeric, ${r.refund}::numeric, ${late},
              ${late ? ctx.actor.id : null}, ${late ? approvalNote : null}, ${ctx.actor.id})
      RETURNING id::text`.execute(tx);
    const returnId = ins.rows[0]!.id;
    const byKey = new Map(rows.map((l) => [l.line_key, l]));
    const moves: [string, string][] = [];
    for (const l of r.lines) {
      const src = byKey.get(l.lineKey)!;
      const qb = await sql<{ q: string }>`SELECT round(${l.qty}::numeric * ${src.unit_ratio}::numeric, 4)::text AS q`.execute(tx);
      const qtyBase = qb.rows[0]!.q;
      await sql`INSERT INTO kiot_return_line (tenant_id, return_id, line_key, item_id, unit_qty, qty_base, gross, net, tax, is_gift)
        VALUES (${t}::bigint, ${returnId}::bigint, ${l.lineKey}, ${l.itemId}, ${l.qty}::numeric, ${qtyBase}::numeric, ${l.refund}::numeric,
                ${l.net}::numeric, ${l.tax}::numeric, ${l.isGift})`.execute(tx);
      await sql`INSERT INTO kiot_stock_move (tenant_id, item_id, kho, qty_base, reason, source_doc_ref, source_line_key, created_by)
        VALUES (${t}::bigint, ${l.itemId}, ${quay.kho}, ${qtyBase}::numeric, 'sale_return', ${docRef}, ${l.lineKey}, ${ctx.actor.id})`.execute(tx);
      moves.push([l.itemId, qtyBase]);
    }
    // số dư kho: cộng lại theo thứ tự item_id (cùng thứ tự khoá với bán, tránh khoá chéo)
    for (const [itemId, q] of moves.sort((x, y) => (x[0] < y[0] ? -1 : x[0] > y[0] ? 1 : 0))) {
      await sql`INSERT INTO kiot_stock_balance (tenant_id, item_id, kho, qty_base) VALUES (${t}::bigint, ${itemId}, ${quay.kho}, ${q}::numeric)
        ON CONFLICT (tenant_id, item_id, kho) DO UPDATE SET qty_base = kiot_stock_balance.qty_base + EXCLUDED.qty_base, updated_at = now()`.execute(tx);
    }
    // đơn gốc: trả hết mọi dòng ⇒ returned, không thì partially_returned
    const after = await loadLines(tx, t, s.id);
    const all = returnableLines(after.sold, after.done).every((l) => /^0(\.0+)?$/.test(l.returnableQty));
    const saleStatus = all ? 'returned' : 'partially_returned';
    await sql`UPDATE kiot_sale SET sale_status = ${saleStatus}, updated_at = now() WHERE tenant_id = ${t}::bigint AND id = ${s.id}::bigint`.execute(tx);
    await documentSpine.mirror(ctx.data.tx, t, SALE_DOC_TYPE, { key: s.doc_ref.split(':')[1]!, status: saleStatus, docNo: s.sale_no, date: s.business_date,
      title: `Đơn bán ${s.sale_no}` }, ctx.actor.id);
    await documentSpine.mirror(ctx.data.tx, t, RETURN_DOC_TYPE, { key, status: 'confirmed', docNo: returnNo, date: businessDate,
      title: `Phiếu trả ${returnNo} (đơn ${s.sale_no})`, total: Number(r.refund) }, ctx.actor.id);
    const out = {
      return_id: docRef, return_no: returnNo, sale_no: s.sale_no, business_date: businessDate, quay: quay.code, refund_method: input.refund_method,
      before_tax: r.net, tax: r.tax, total: r.refund, late, deadline: r.deadline, sale_status: saleStatus,
      lines: r.lines.map((l) => ({ line_key: l.lineKey, item_id: l.itemId, qty: l.qty, refund: l.refund, net: l.net, tax: l.tax, is_gift: l.isGift })),
    };
    const version = await ctx.documents.saveVersion(docRef as never, { ...out, sale_doc_ref: s.doc_ref, reason: input.reason.trim() });
    await ctx.events.emit('kiot.return.created', { doc_ref: docRef, return_no: returnNo, sale_doc_ref: s.doc_ref, version, total: r.refund,
      refund_method: input.refund_method, business_date: businessDate, late },
      { subject: docRef, version, dedupeKey: `${docRef}@${version}` });
    return { ...out, version };
  },
});

export const returnListAction = defineAction({
  id: 'kiot.return.list', title: 'Danh sách phiếu trả hàng',
  permission: 'kiot:ban-hang-xem', effect: 'read', idempotency: 'natural',
  input: z.object({ from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }),
  output: z.object({ items: z.array(z.object({ return_no: z.string(), sale_no: z.string(), quay: z.string(), business_date: z.string(), total: z.string(),
    refund_method: z.string(), reason: z.string(), late: z.boolean(), item_count: z.number() })), total: z.string() }),
  expose: { http: { method: 'GET', path: '/api/v1/kiot/tra-hang' }, mcp: true, ai: 'read' },
  async handler(ctx, input) {
    if (input.from > input.to) throw Errors.validation('Ngày bắt đầu sau ngày kết thúc', { code: 'RANGE_INVALID' });
    const rows = (await sql<{ return_no: string; sale_no: string; quay: string; business_date: string; total: string; refund_method: string; reason: string; late: boolean; item_count: number }>`
      SELECT r.return_no, s.sale_no, q.code AS quay, to_char(r.business_date, 'YYYY-MM-DD') AS business_date, r.total::text, r.refund_method, r.reason, r.late,
             (SELECT count(*)::int FROM kiot_return_line l WHERE l.return_id = r.id) AS item_count
        FROM kiot_return r JOIN kiot_sale s ON s.id = r.sale_id JOIN kiot_quay q ON q.id = r.quay_id
       WHERE r.tenant_id = ${ctx.tenant.id}::bigint AND r.business_date BETWEEN ${input.from}::date AND ${input.to}::date
       ORDER BY r.id DESC LIMIT 2000`.execute(ctx.data.tx as unknown as Tx)).rows;
    const total = rows.reduce((a, x) => a + BigInt(x.total.replace(/\.00$/, '')), 0n).toString();
    return { items: rows.map((x) => ({ ...x, total: x.total.replace(/\.00$/, '') })), total };
  },
});
