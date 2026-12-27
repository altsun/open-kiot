// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 05:35 PM Johnny Chu - Chu Hoàng Anh] P5-HDDT-DC — hoá đơn điều chỉnh giảm của phiếu trả: xem trước, người dùng xác nhận mới gửi, gửi lại (open-pos react/src/features/einvoice/ReturnAdjustmentDialog.tsx; includes/class-tgs-pos-mirror-tax-adjust.php). Trả hàng không bao giờ chờ hay hỏng vì phần này.
import { z } from 'zod';
import { sql } from 'kysely';
import { defineAction, type ActionContext } from '@bizcity/platform/core/actions';
import { Errors } from '@bizcity/platform/core/errors';
import { invoiceReductions, rateOfTaxCode } from '@open-kiot/retail-kernel';
import { money, qty } from '../ban-hang/doc.js';
import { assertCounterStaff, type Tx } from '../ban-hang/nap.js';
import { assertBookOpen, bookClosed } from '../khoa-so/chan.js';
import { mayPost } from '../ke-toan/duoc-ghi.js';
import { requeue, saveDraft, writeLog } from './ghi.js';
import { defaultProvider, type Buyer, type InvoiceItem } from './nha-cung-cap.js';
import { E_COLS, EMPTY_BUYER, issuerOf, readEinvoice, totalsOf, type EinvoiceRow } from './xem-truoc.js';

/** Trước khi có bản ghi: chưa gửi (gửi được), chờ hoá đơn gốc, đơn gốc chưa xuất hoá đơn, không cần điều chỉnh. Sau đó là trạng thái hoá đơn. */
export const ADJUST_STATES = ['none', 'waiting', 'no_original', 'not_required', 'queued', 'issued', 'done', 'issue_error', 'cqt_error'] as const;
type AdjustState = (typeof ADJUST_STATES)[number];
interface Head { id: string; return_no: string; sale_id: string; sale_ref: string; sale_no: string; quay_id: string; quay: string; chi_nhanh: string; reason: string }
const head = async (tx: Tx, t: string, no: string) => (await sql<Head>`SELECT r.id::text, r.return_no, s.id::text AS sale_id, s.doc_ref AS sale_ref, s.sale_no, q.id::text AS quay_id, q.code AS quay, q.chi_nhanh, r.reason
  FROM kiot_return r JOIN kiot_sale s ON s.id = r.sale_id AND s.tenant_id = r.tenant_id JOIN kiot_quay q ON q.id = r.quay_id AND q.tenant_id = r.tenant_id WHERE r.tenant_id = ${t}::bigint AND r.return_no = ${no}`.execute(tx)).rows[0];

/** Dòng của phiếu trả có trên hoá đơn gốc, kèm số giảm. Tính lại từ mọi phiếu trả của đơn theo thứ tự lập. */
async function reductionLines(tx: Tx, t: string, h: Head, original: EinvoiceRow): Promise<InvoiceItem[]> {
  const rows = (await sql<{ line_key: string; paid: string; refunds: { id: string; gross: string; qty: string }[] }>`
    SELECT l.line_key, l.gross::text AS paid, jsonb_agg(jsonb_build_object('id', r.id::text, 'gross', x.gross::text, 'qty', x.unit_qty::text) ORDER BY r.id) AS refunds
      FROM kiot_sale_line l JOIN kiot_return r ON r.tenant_id = l.tenant_id AND r.sale_id = l.sale_id JOIN kiot_return_line x ON x.tenant_id = r.tenant_id AND x.return_id = r.id AND x.line_key = l.line_key
     WHERE l.tenant_id = ${t}::bigint AND l.sale_id = ${h.sale_id}::bigint GROUP BY l.id, l.line_key, l.gross ORDER BY l.id`.execute(tx)).rows;
  return rows.flatMap((l) => {
    const declared = original.lines.find((x) => x.line_key === l.line_key), at = l.refunds.findIndex((x) => x.id === h.id);
    if (!declared || at < 0) return [];
    const cut = invoiceReductions({ invoice: declared, taxRate: rateOfTaxCode(declared.tax_code), paid: money(l.paid), refunds: l.refunds.map((x) => money(x.gross)) })[at]!;
    return cut.gross === '0' ? [] : [{ ...declared, ...cut, qty: qty(l.refunds[at]!.qty) }];
  });
}

interface Adjustment { h: Head; state: AdjustState; original: EinvoiceRow | null; row: EinvoiceRow | null; lines: InvoiceItem[] }
export async function loadAdjustment(tx: Tx, t: string, actor: string, no: string): Promise<Adjustment> {
  const h = await head(tx, t, no);
  if (!h) throw Errors.notFound(`phiếu trả ${no}`);
  await assertCounterStaff(tx, t, h.quay, actor);
  const original = await readEinvoice(tx, t, h.sale_ref);
  const row = (await sql<EinvoiceRow>`SELECT ${E_COLS} FROM kiot_einvoice e WHERE e.tenant_id = ${t}::bigint AND e.return_id = ${h.id}::bigint`.execute(tx)).rows[0] ?? null;
  if (row) return { h, original, row, lines: row.lines, state: row.state as AdjustState };
  if (!original || original.state === 'accounting') return { h, original, row, lines: [], state: 'no_original' };
  if (original.state === 'skipped') return { h, original, row, lines: [], state: 'not_required' };
  const lines = await reductionLines(tx, t, h, original);
  return { h, original, row, lines, state: lines.length === 0 ? 'not_required' : original.state === 'done' ? 'none' : original.invoice_no || original.state === 'queued' ? 'waiting' : 'no_original' };
}

const lineOut = z.object({ line_key: z.string(), name: z.string(), unit: z.string(), qty: z.string(), unit_price: z.string(), tax_code: z.string(), net: z.string(), tax: z.string(), gross: z.string() });
const adjustOut = z.object({ return_no: z.string(), sale_id: z.string(), sale_no: z.string(), state: z.enum(ADJUST_STATES), enabled: z.boolean(), simulated: z.boolean(), can_send: z.boolean(), book_closed: z.string(),
  original: z.object({ invoice_no: z.string(), invoice_date: z.string().nullable() }), buyer: z.object({ tax_code: z.string(), name: z.string(), company: z.string(), address: z.string(), phone: z.string(), email: z.string() }),
  reason: z.string(), /** Số giảm, ghi dương. */ lines: z.array(lineOut), totals: z.object({ net: z.string(), tax: z.string(), gross: z.string() }), invoice_no: z.string(), invoice_date: z.string().nullable(), code: z.string(), message: z.string() });
const SENDABLE: readonly AdjustState[] = ['none', 'issue_error', 'cqt_error'];
async function show(ctx: ActionContext, a: Adjustment) {
  const buyer: Buyer = a.original?.buyer ?? EMPTY_BUYER, on = (await issuerOf(ctx.data.tx as unknown as Tx, ctx.tenant.id)) === 'kiot', closed = await bookClosed(ctx.data.tx as unknown as Tx, ctx.tenant.id, { returnId: a.h.id });
  return { return_no: a.h.return_no, sale_id: a.h.sale_ref, sale_no: a.h.sale_no, state: a.state, enabled: on, simulated: (a.original?.provider ?? '') === 'gia_lap', can_send: on && closed === null && SENDABLE.includes(a.state), book_closed: closed ?? '',
    original: { invoice_no: a.original?.invoice_no ?? '', invoice_date: a.original?.invoice_date ?? null }, buyer: { ...EMPTY_BUYER, ...buyer }, reason: a.h.reason, lines: a.lines, totals: totalsOf(a.lines),
    invoice_no: a.row?.invoice_no ?? '', invoice_date: a.row?.invoice_date ?? null, code: a.row?.code ?? '', message: a.row?.message ?? '' };
}
const input = z.object({ return_no: z.string().regex(/^[A-Z0-9_.-]{1,40}$/) }), PATH = '/api/v1/kiot/hoa-don/tra/:return_no';
const branchOf = async (ctx: ActionContext, i: { return_no: string }) => (await head(ctx.data.tx as unknown as Tx, ctx.tenant.id, i.return_no))?.chi_nhanh || null;

export const einvoiceAdjustmentGetAction = defineAction({
  id: 'kiot.einvoice-adjustment.get', title: 'Xem hoá đơn điều chỉnh của phiếu trả', permission: 'kiot:hoa-don-xem', effect: 'read', idempotency: 'natural', input, output: adjustOut,
  expose: { http: { method: 'GET', path: PATH }, mcp: false, ai: 'read' }, branchOf,
  handler: async (ctx, i) => show(ctx, await loadAdjustment(ctx.data.tx as unknown as Tx, ctx.tenant.id, ctx.actor.id, i.return_no)),
});

export const einvoiceAdjustmentIssueAction = defineAction({
  id: 'kiot.einvoice-adjustment.issue', title: 'Gửi hoá đơn điều chỉnh của phiếu trả', permission: 'kiot:hoa-don-lap', effect: 'write', idempotency: 'required', sideEffects: ['documents'], input, output: adjustOut,
  expose: { http: { method: 'POST', path: `${PATH}/phat-hanh` }, mcp: false, ai: 'deny' }, branchOf,
  evidence: { objectType: 'kiot.return', objectId: (i) => i.return_no },
  async handler(ctx, i) {
    const tx = ctx.data.tx as unknown as Tx, t = ctx.tenant.id, h = await head(tx, t, i.return_no);
    // khoá đơn gốc: hai người cùng bấm, hoặc hoá đơn gốc đang đổi trạng thái, thì xếp hàng
    if (h) await sql`SELECT id FROM kiot_sale WHERE tenant_id = ${t}::bigint AND id = ${h.sale_id}::bigint FOR UPDATE`.execute(tx);
    const a = await loadAdjustment(tx, t, ctx.actor.id, i.return_no);
    await assertBookOpen(tx, t, { returnId: a.h.id });
    if (!SENDABLE.includes(a.state)) throw Errors.conflict(MESSAGE[a.state] ?? 'Phiếu này không gửi điều chỉnh được', { code: 'ADJUSTMENT_NOT_SENDABLE', state: a.state });
    if ((await issuerOf(tx, t)) !== 'kiot') throw Errors.conflict('Kiot không phải nơi phát hành hoá đơn của cửa hàng', { code: 'EINVOICE_OFF' });
    if (!(await mayPost(tx, t, { quayId: a.h.quay_id }))) throw Errors.conflict('Quầy này chưa ghi sổ ở Kiot', { code: 'CUTOVER_NO_POST' });
    let id = a.row?.id;
    if (id) await requeue(tx, id, a.state === 'issue_error' ? 'queued' : 'issued');
    else {
      const provider = defaultProvider(t);
      if (!provider) throw Errors.conflict('Chưa nối nhà cung cấp hoá đơn điện tử', { code: 'NO_PROVIDER' });
      id = await saveDraft(tx, t, { saleId: a.h.sale_id, returnId: a.h.id, state: 'queued', provider: provider.name, buyer: { ...EMPTY_BUYER, ...a.original!.buyer }, skip: [], lines: a.lines, ...totalsOf(a.lines), by: ctx.actor });
    }
    await writeLog(tx, t, id, { step: 'request', outcome: a.row ? 'retry' : 'queued', actor: ctx.actor.name });
    return show(ctx, await loadAdjustment(tx, t, ctx.actor.id, i.return_no));
  },
});
const MESSAGE: Partial<Record<AdjustState, string>> = { waiting: 'Hoá đơn gốc chưa được cơ quan thuế nhận: chờ xong rồi mới điều chỉnh', no_original: 'Đơn gốc chưa xuất hoá đơn: không có gì để điều chỉnh', not_required: 'Phiếu trả này không cần điều chỉnh hoá đơn',
  queued: 'Hoá đơn điều chỉnh đang được gửi', issued: 'Hoá đơn điều chỉnh đang được gửi', done: 'Phiếu trả này đã có hoá đơn điều chỉnh' };
