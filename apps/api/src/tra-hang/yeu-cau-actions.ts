// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-28 12:11 AM Johnny Chu - Chu Hoàng Anh] L2-TRA-DUYET — gửi, xem, duyệt, từ chối yêu cầu trả quá hạn / trả đơn của cửa hàng khác. Còn trong hạn và cửa hàng nhận được thì không cho gửi: lập phiếu trả luôn.
import { z } from 'zod';
import { sql } from 'kysely';
import { defineAction, type ActionContext, type ActionSideEffect } from '@bizcity/platform/core/actions';
import { Errors } from '@bizcity/platform/core/errors';
import { assertCounterStaff, loadQuay, quayBranch, type Tx } from '../ban-hang/nap.js';
import { loadSale } from '../ban-hang/tra-hang-nap.js';
import { assertReturnHere, blocksOf, PERM_TAX_RETURN, ruleOf } from './luat.js';
import { assertReturnable, weighReturn } from './tinh.js';
import { CONDITION, decideRequest, openRequest, readRequest, readRequests, requestOut, STATUS } from './yeu-cau.js';

const PATH = '/api/v1/kiot/tra-hang/yeu-cau';
const tx = (ctx: Pick<ActionContext, 'data'>) => ctx.data.tx as unknown as Tx;
const DAY = z.string().regex(/^\d{4}-\d{2}-\d{2}$/), ID = z.string().regex(/^\d{1,18}$/);
const sideEffects: ActionSideEffect[] = ['documents'];
const evidence = { objectType: 'kiot.return-request', objectId: (_i: unknown, o: { request_id: string }) => o.request_id };
const branchOfRequest = async (ctx: ActionContext, i: { request_id: string }) =>
  (await sql<{ b: string }>`SELECT chi_nhanh AS b FROM kiot_yeu_cau_tra WHERE tenant_id = ${ctx.tenant.id}::bigint AND id = ${i.request_id}::bigint`.execute(tx(ctx))).rows[0]?.b || null;

export const returnRequestCreateAction = defineAction({
  id: 'kiot.return-request.create', title: 'Gửi yêu cầu duyệt trả hàng quá hạn / đơn cửa hàng khác',
  permission: 'kiot:tra-hang-lap', effect: 'write', idempotency: 'required', sideEffects,
  input: z.object({ quay: z.string().regex(/^[A-Z0-9_.-]{1,20}$/), sale_no: z.string().regex(/^[A-Z0-9_.-]{1,40}$/),
    lines: z.array(z.object({ line_key: z.string().regex(/^[A-Za-z0-9_.-]{1,64}$/), qty: z.string().regex(/^\d+(\.\d+)?$/), condition: CONDITION.default('good') })).min(1).max(200),
    reason: z.string().max(500), note: z.string().max(500).default('') }),
  output: requestOut,
  expose: { http: { method: 'POST', path: PATH, status: 201 }, mcp: false, ai: 'deny' },
  branchOf: (ctx, i) => quayBranch(tx(ctx), ctx.tenant.id, i.quay), evidence,
  async handler(ctx, i) {
    const t = ctx.tenant.id, quay = await loadQuay(tx(ctx), t, i.quay);
    await assertCounterStaff(tx(ctx), t, quay.code, ctx.actor.id);
    const sale = await loadSale(tx(ctx), t, i.sale_no, true), rule = await ruleOf(tx(ctx), t, quay.chiNhanh);
    assertReturnable(sale);
    const gate = { sale, branch: quay.chiNhanh, rule, mayTaxReturn: ctx.can(PERM_TAX_RETURN) };
    const cross = (await blocksOf(tx(ctx), t, { ...gate, crossApproved: false })).some((b) => b.approvable);
    await assertReturnHere(tx(ctx), t, { ...gate, crossApproved: true }); // mã số thuế, hoá đơn: không ai duyệt bỏ qua được
    const w = await weighReturn(tx(ctx), t, { sale, branch: quay.chiNhanh, rule, lines: i.lines, reason: i.reason, approved: true });
    if (!w.late && !cross) throw Errors.conflict(`Đơn ${sale.sale_no} còn trong hạn trả (hạn cuối ${w.r.deadline}): lập phiếu trả luôn, không cần duyệt`, { code: 'RETURN_REQUEST_NOT_NEEDED', deadline: w.r.deadline });
    const id = await openRequest(tx(ctx), ctx, { saleId: sale.id, saleNo: sale.sale_no, branch: quay.chiNhanh, crossShop: cross, late: w.late, refund: w.r.refund, deadline: w.r.deadline, reason: i.reason, note: i.note,
      lines: w.r.lines.map((l) => ({ line_key: l.lineKey, qty: l.qty, condition: w.conditions.get(l.lineKey)!, refund: l.refund })) });
    return readRequest(tx(ctx), t, id);
  },
});

export const returnRequestDecideAction = defineAction({
  id: 'kiot.return-request.decide', title: 'Duyệt hoặc từ chối yêu cầu trả hàng',
  permission: 'kiot:tra-hang-duyet', effect: 'write', idempotency: 'required', sideEffects,
  input: z.object({ request_id: ID, approve: z.boolean(), note: z.string().trim().max(500).default('').describe('Bắt buộc khi từ chối') }), output: requestOut,
  expose: { http: { method: 'POST', path: `${PATH}/:request_id/quyet-dinh` }, mcp: false, ai: 'deny' },
  branchOf: branchOfRequest, evidence,
  async handler(ctx, i) {
    await decideRequest(tx(ctx), ctx, i.request_id, i.approve, i.note);
    return readRequest(tx(ctx), ctx.tenant.id, i.request_id);
  },
});

/** Người theo chi nhánh chỉ thấy yêu cầu của chi nhánh nhận trả mình thuộc về. */
const mine = (ctx: ActionContext) => sql`(${ctx.branchScope === null} OR y.chi_nhanh = '' OR y.chi_nhanh = ANY(${[...(ctx.branchScope ?? [])]}::text[]))`;
export const returnRequestListAction = defineAction({
  id: 'kiot.return-request.list', title: 'Danh sách yêu cầu duyệt trả hàng',
  permission: 'kiot:ban-hang-xem', effect: 'read', idempotency: 'natural',
  input: z.object({ status: z.enum(STATUS).optional(), from: DAY.optional().describe('Ngày gửi, giờ Việt Nam'), to: DAY.optional() }), output: z.object({ items: z.array(requestOut) }),
  expose: { http: { method: 'GET', path: PATH }, mcp: true, ai: 'read' },
  handler: async (ctx, i) => ({ items: await readRequests(tx(ctx), ctx.tenant.id, sql`${mine(ctx)} AND (${i.status ?? null}::text IS NULL OR y.status = ${i.status ?? null})
    AND (${i.from ?? null}::date IS NULL OR (y.requested_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date >= ${i.from ?? null}::date) AND (${i.to ?? null}::date IS NULL OR (y.requested_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date <= ${i.to ?? null}::date)`) }),
});
