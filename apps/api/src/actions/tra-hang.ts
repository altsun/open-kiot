// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 10:37 AM Johnny Chu - Chu Hoàng Anh] POS-TR — trả hàng tại quầy (OpenPOS hộp "Hoàn hàng" + tgs_pos_prepare/commit_return_order;
//   máy chủ thật ở open-ketoan modules/pos returns). Luật tiền + hạn + quà ở retail-kernel computeReturn (thuần, có vector).
//   kiot.return.prepare: dòng còn trả được của một đơn + hạn trả (chỉ đọc).
//   kiot.return.create: ghi MỘT giao dịch — khoá đơn gốc (hai người trả cùng đơn ⇒ lần lượt), phiếu + dòng (chỉ thêm), hàng về kho quầy nhận trả,
//   đơn gốc đổi trạng thái, phản chiếu chứng từ, sự kiện kiot.return.created. Gửi lại cùng khoá ⇒ cùng phiếu (lõi).
//   kiot.return.list: phiếu trả theo khoảng ngày.
//   Đổi hàng: actions/doi-hang.ts. Chưa làm (BACKLOG): tình trạng hàng lỗi ⇒ kho hàng trả lại, yêu cầu duyệt trả quá hạn hai bước, khác cửa hàng cùng MST,
//   chặn đơn đã xuất hoá đơn có MST, hoá đơn điều chỉnh, phiếu chi trả tiền.
import { z } from 'zod';
import { sql } from 'kysely';
import { defineAction } from '@bizcity/platform/core/actions';
import { Errors } from '@bizcity/platform/core/errors';
import { fromScaled, SCALE, toScaled, returnDeadline, returnableLines, daysSince } from '@open-kiot/retail-kernel';
import { RETURN_DOC_TYPE } from '@open-kiot/module-ban-hang';
import { quayBranch, type Tx } from '../ban-hang/nap.js';
import { loadLines, loadSale, returnDays } from '../ban-hang/tra-hang-nap.js';
import { createReturn } from '../ban-hang/lap-phieu-tra.js';

const DEC = z.string().regex(/^\d+(\.\d+)?$/, 'Số thập phân dạng chuỗi, không âm');
const SALE_NO = z.string().regex(/^[A-Z0-9_.-]{1,40}$/);
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date());

const lineOut = z.object({ line_key: z.string(), item_id: z.string(), is_gift: z.boolean(), sold_qty: z.string(), returned_qty: z.string(), returnable_qty: z.string(),
  line_total: z.string(), refunded_amount: z.string(),
  // [2026-12-27 02:18 PM Johnny Chu - Chu Hoàng Anh] L2-TQ — quà theo chương trình: hàng mua của chương trình (trống = cả đơn) để màn trả tự điền quà phải trả; null = hàng mua hoặc quà tay
  unit_ratio: z.string(), gift: z.object({ program_id: z.string(), program_name: z.string(), main_items: z.array(z.string()) }).nullable() });

export const returnPrepareAction = defineAction({
  id: 'kiot.return.prepare', title: 'Xem dòng còn trả được của đơn',
  permission: 'kiot:ban-hang-xem', effect: 'read', idempotency: 'natural',
  input: z.object({ sale_no: SALE_NO }),
  output: z.object({ sale_no: z.string(), business_date: z.string(), sale_status: z.string(), days: z.number(), deadline: z.string(), late: z.boolean(), lines: z.array(lineOut) }),
  expose: { http: { method: 'GET', path: '/api/v1/kiot/tra-hang/chuan-bi' }, mcp: true, ai: 'read' },
  async handler(ctx, input) {
    const tx = ctx.data.tx as unknown as Tx;
    const s = await loadSale(tx, ctx.tenant.id, input.sale_no, false);
    const { sold, done, gifts } = await loadLines(tx, ctx.tenant.id, s.id);
    const days = await returnDays(tx as never, ctx.tenant.id);
    return {
      sale_no: s.sale_no, business_date: s.business_date, sale_status: s.sale_status, days,
      deadline: returnDeadline(s.business_date, days), late: daysSince(s.business_date, today()) > days,
      lines: returnableLines(sold, done).map((l) => ({ line_key: l.lineKey, item_id: l.itemId, is_gift: l.isGift, sold_qty: l.soldQty, returned_qty: l.returnedQty,
        returnable_qty: l.returnableQty, line_total: l.lineTotal, refunded_amount: l.refundedAmount,
        unit_ratio: fromScaled(toScaled(l.unitRatio ?? '1', SCALE.ratio), SCALE.ratio), gift: l.gift ? { program_id: l.gift.programId, program_name: gifts.get(l.lineKey)!.program_name, main_items: [...l.gift.mainItems] } : null })),
    };
  },
});

export const createIn = z.object({
  quay: z.string().regex(/^[A-Z0-9_.-]{1,20}$/),
  sale_no: SALE_NO,
  lines: z.array(z.object({ line_key: z.string().regex(/^[A-Za-z0-9_.-]{1,64}$/), qty: DEC })).min(1).max(200),
  reason: z.string().max(500),
  note: z.string().max(500).optional(),
  refund_method: z.enum(['TM', 'CK']).default('TM'),
  /** Trả quá hạn: người có kiot:tra-hang-duyet ghi lý do duyệt (≥ 3 ký tự). */
  approval_note: z.string().max(500).optional(),
});
export const createOut = z.object({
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
  handler: async (ctx, input) => (await createReturn(ctx, input)).out,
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
