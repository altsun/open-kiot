// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 04:02 PM Johnny Chu - Chu Hoàng Anh] L2-HTT — đổi hoặc chia hình thức của một khoản đã thu (tiền của đơn, phiếu thu nợ), theo open-pos functions/ajax/class-tgs-pos-ajax-receipt-method.php: ai bán được thì sửa được, số tiền không đổi, mỗi lần sửa có nhật ký.
//   Khác POS: phần QR ngân hàng đã báo có thì không sửa được (tiền đã vào đúng tài khoản), đơn đã huỷ cũng vậy. Biên bản của ca đã chốt không đổi.
import { z } from 'zod';
import { sql } from 'kysely';
import { defineAction, type ActionContext } from '@bizcity/platform/core/actions';
import { Errors } from '@bizcity/platform/core/errors';
import { assertReviewed } from '../ban-mat-mang/cho-duyet.js';
import { checkPaymentFix, collectDebt, SaleRuleError } from '@open-kiot/retail-kernel';
import { money } from '../ban-hang/doc.js';
import { assertCounterStaff, type Tx } from '../ban-hang/nap.js';
import { assertBookOpen } from '../khoa-so/chan.js';

const line = z.object({ method: z.string().max(32), amount: z.string().regex(/^\d{1,15}$/, 'Số tiền là số đồng nguyên') });
interface Target { kind: 'sale' | 'debt'; id: string; doc_ref: string; no: string; amount: string; quay: string; chi_nhanh: string; status: string; bank: boolean; voucher: boolean }
async function target(tx: Tx, t: string, cid: string): Promise<Target | undefined> {
  return (await sql<Target>`
    SELECT 'sale' AS kind, s.id::text, s.doc_ref, s.sale_no AS no, p.amount::text, q.code AS quay, q.chi_nhanh, s.sale_status AS status, (s.qr_source = 'bank' AND p.collection_id = s.qr_collection_id) AS bank,
           EXISTS (SELECT 1 FROM kiot_sale_voucher v WHERE v.tenant_id = p.tenant_id AND v.sale_id = p.sale_id AND v.kind = 'brand' AND p.method_code = 'VOUCHER' AND v.code = p.reference) AS voucher
      FROM kiot_sale_payment p JOIN kiot_sale s ON s.id = p.sale_id AND s.tenant_id = p.tenant_id JOIN kiot_quay q ON q.id = s.quay_id AND q.tenant_id = s.tenant_id
     WHERE p.tenant_id = ${t}::bigint AND p.collection_id = ${cid}
    UNION ALL
    SELECT 'debt', r.id::text, r.doc_ref, r.receipt_no, r.amount::text, q.code, q.chi_nhanh, 'confirmed', false, false
      FROM kiot_debt_receipt r JOIN kiot_quay q ON q.id = r.quay_id AND q.tenant_id = r.tenant_id WHERE r.tenant_id = ${t}::bigint AND r.collection_id = ${cid}`.execute(tx)).rows[0];
}
const current = async (tx: Tx, t: string, x: Target, cid: string) => (await sql<{ method: string; amount: string; collection_id: string }>`
  SELECT method_code AS method, amount::text, collection_id FROM ${sql.table(x.kind === 'sale' ? 'kiot_sale_payment_hl' : 'kiot_debt_receipt_hl')} WHERE tenant_id = ${t}::bigint AND origin_id = ${cid} ORDER BY n`.execute(tx))
  .rows.map((r) => ({ ...r, amount: money(r.amount) }));

async function announce(ctx: ActionContext, x: Target, fixId: string, cid: string, before: object[], lines: { method: string; amount: string; collection_id: string }[]) {
  const tx = ctx.data.tx as unknown as Tx, t = ctx.tenant.id, base = { doc_ref: x.doc_ref, origin_id: cid, before };
  const opt = (type: string) => ({ subject: x.doc_ref, dedupeKey: `${type}:${fixId}` });
  if (x.kind === 'sale') return ctx.events.emit('kiot.sale.payment-method-changed', { ...base, lines }, opt('kiot.sale.payment-method-changed'));
  // phiếu thu nợ: mỗi hình thức mới kèm phần chia về từng đơn, nối tiếp như lúc thu
  const parts = (await sql<{ ref: string; remaining: string }>`SELECT s.doc_ref AS ref, a.amount::text AS remaining FROM kiot_debt_allocation a JOIN kiot_sale s ON s.id = a.sale_id AND s.tenant_id = a.tenant_id
    WHERE a.tenant_id = ${t}::bigint AND a.receipt_id = ${x.id}::bigint ORDER BY a.id`.execute(tx)).rows;
  const split = collectDebt(parts, lines).map((r, i) => ({ ...lines[i]!, allocations: r.allocations.map((a) => ({ sale_id: a.ref, amount: a.amount })) }));
  return ctx.events.emit('kiot.debt.payment-method-changed', { ...base, lines: split }, opt('kiot.debt.payment-method-changed'));
}

export const paymentFixAction = defineAction({
  id: 'kiot.payment.fix-method', title: 'Sửa hình thức của một khoản đã thu',
  permission: 'kiot:ban-hang-lap', effect: 'write', idempotency: 'required', sideEffects: ['documents'],
  input: z.object({
    /** Mã khoản thu gốc: payments[].origin_id hoặc collections[].origin_id của kiot.sale.get. */
    origin_id: z.string().regex(/^[A-Za-z0-9:_.-]{1,60}$/),
    /** Một dòng = đổi hình thức; nhiều dòng = chia. Luôn gửi trọn bộ, tổng bằng số đã thu. */
    lines: z.array(line).min(1).max(5), reason: z.string().trim().max(500).default('') }),
  output: z.object({ doc_ref: z.string(), doc_no: z.string(), origin_id: z.string(), changed: z.boolean(), lines: z.array(z.object({ method: z.string(), amount: z.string(), collection_id: z.string() })) }),
  expose: { http: { method: 'POST', path: '/api/v1/kiot/khoan-thu/hinh-thuc' }, mcp: false, ai: 'deny' },
  branchOf: async (ctx, i) => (await target(ctx.data.tx as unknown as Tx, ctx.tenant.id, i.origin_id))?.chi_nhanh || null,
  evidence: { objectType: 'kiot.payment', objectId: (i) => i.origin_id },
  async handler(ctx, i) {
    const tx = ctx.data.tx as unknown as Tx, t = ctx.tenant.id, cid = i.origin_id;
    // khoá đơn / phiếu rồi mới đọc: đơn đang huỷ hoặc người khác đang sửa cùng khoản thì xếp hàng
    const seen = await target(tx, t, cid);
    if (!seen) throw Errors.notFound(`khoản thu ${cid}`);
    await sql`SELECT id FROM ${sql.table(seen.kind === 'sale' ? 'kiot_sale' : 'kiot_debt_receipt')} WHERE tenant_id = ${t}::bigint AND id = ${seen.id}::bigint FOR UPDATE`.execute(tx);
    const x = (await target(tx, t, cid))!;
    await assertCounterStaff(tx, t, x.quay, ctx.actor.id);
    await assertBookOpen(tx, t, x.kind === 'sale' ? { sales: [x.id] } : { receipt: x.id }); // P5-KSO
    if (x.kind === 'sale') await assertReviewed(tx, t, x.id); // P-OFF
    if (x.status === 'voided') throw Errors.conflict(`Đơn ${x.no} đã huỷ`, { code: 'SALE_VOIDED' });
    if (x.bank) throw Errors.conflict('Ngân hàng đã báo có khoản này: không sửa hình thức', { code: 'PAYMENT_BANK_CONFIRMED' });
    if (x.voucher) throw Errors.conflict('Khoản này do voucher hãng trả: không sửa hình thức', { code: 'PAYMENT_VOUCHER' });
    try { checkPaymentFix(x.kind, money(x.amount), i.lines); } catch (e) {
      if (e instanceof SaleRuleError) throw Errors.validation(e.message, { code: e.code });
      throw e;
    }
    const before = await current(tx, t, x, cid), pair = (v: { method: string; amount: string }[]) => v.map(({ method, amount }) => ({ method, amount: money(amount) }));
    const out = { doc_ref: x.doc_ref, doc_no: x.no, origin_id: cid };
    if (JSON.stringify(pair(before)) === JSON.stringify(pair(i.lines))) return { ...out, changed: false, lines: before };
    const id = (await sql<{ id: string }>`INSERT INTO kiot_payment_fix (tenant_id, collection_id, sale_id, receipt_id, before, lines, reason, created_by, created_by_name)
      VALUES (${t}::bigint, ${cid}, ${x.kind === 'sale' ? x.id : null}::bigint, ${x.kind === 'debt' ? x.id : null}::bigint, ${JSON.stringify(pair(before))}::jsonb, ${JSON.stringify(pair(i.lines))}::jsonb, ${i.reason}, ${ctx.actor.id}, ${ctx.actor.name.slice(0, 200)})
      RETURNING id::text`.execute(tx)).rows[0]!.id;
    const lines = await current(tx, t, x, cid);
    await announce(ctx, x, id, cid, pair(before), lines);
    return { ...out, changed: true, lines };
  },
});
