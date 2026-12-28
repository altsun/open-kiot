// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 10:14 PM Johnny Chu - Chu Hoàng Anh] L2-QR-GD — mã VietQR động của đơn, hỏi ngân hàng xem tiền đã về, và danh sách giao dịch. Theo open-pos includes/class-tgs-pos-qr-gateway.php và class-tgs-pos-payment-transactions-gateway.php. Tài khoản nhận lấy từ cấu hình QR đã được duyệt của cửa hàng.
import { sql } from 'kysely';
import { z } from 'zod';
import { defineAction, type ActionContext } from '@bizcity/platform/core/actions';
import { Errors } from '@bizcity/platform/core/errors';
import { findQrBank, transferContent, vietQr } from '@open-kiot/retail-kernel';
import { SALE_DOC_TYPE } from '@open-kiot/module-ban-hang';
import { receive, SALE_ID } from '../actions/cho-tien.js';
import { saleOut } from '../actions/ban-hang-doc.js';
import { collectedOf } from '../ban-hang/cong-no.js';
import { money, saleBranch } from '../ban-hang/doc.js';
import { assertCounterStaff, loadQuay, quayBranch, type Tx } from '../ban-hang/nap.js';
import { configOf } from './cau-hinh.js';
import { bankGateway, findTransfer, listTxns } from './cong.js';

const txOf = (ctx: ActionContext) => ctx.data.tx as unknown as Tx, QUAY = z.string().min(1).max(32), DAY = z.string().date();
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date());
const ofQuay = (ctx: ActionContext, i: { quay: string }) => quayBranch(txOf(ctx), ctx.tenant.id, i.quay), ofSale = (ctx: ActionContext, i: { sale_id: string }) => saleBranch(txOf(ctx), ctx.tenant.id, i.sale_id);

const account = z.object({ bank_bin: z.string(), bank_code: z.string(), bank_name: z.string(), account_number: z.string(), account_holder: z.string() });
const readiness = z.object({ ready: z.boolean(), reason: z.enum(['', 'NOT_SENT', 'NOT_APPROVED', 'NO_ACCOUNT']), message: z.string(), account: account.nullable(), /** có cổng tự kiểm tiền về */ auto_check: z.boolean(), gateway: z.string() });
const WHY = { NOT_SENT: 'Cửa hàng chưa gửi cấu hình nhận tiền QR: mở Thiết lập, Cấu hình QR và bill bán hàng để gửi', NOT_APPROVED: 'Cấu hình QR của cửa hàng chưa được duyệt: chờ quản trị duyệt, hoặc sửa theo ghi chú rồi gửi lại', NO_ACCOUNT: 'Cấu hình QR chưa có ngân hàng và số tài khoản nhận tiền: bổ sung rồi gửi lại' } as const;
async function readyOf(ctx: ActionContext, branch: string): Promise<z.infer<typeof readiness>> {
  const c = await configOf(txOf(ctx), ctx.tenant.id, branch), g = bankGateway(), rest = { auto_check: g !== null, gateway: g?.name ?? '' };
  const reason = !c ? 'NOT_SENT' as const : c.status !== 'approved' ? 'NOT_APPROVED' as const : c.account_number === '' || !findQrBank(c.bank_bin) ? 'NO_ACCOUNT' as const : '' as const;
  return reason !== '' ? { ready: false, reason, message: WHY[reason], account: null, ...rest }
    : { ready: true, reason, message: '', account: { bank_bin: c!.bank_bin, bank_code: c!.bank_code, bank_name: c!.bank_name, account_number: c!.account_number, account_holder: c!.account_holder }, ...rest };
}

export const qrReadyAction = defineAction({
  id: 'kiot.qr.ready', title: 'Quầy có nhận chuyển khoản QR được không', permission: 'kiot:ban-hang-lap', effect: 'read', idempotency: 'natural', branchOf: ofQuay,
  input: z.object({ quay: QUAY }), output: readiness,
  expose: { http: { method: 'GET', path: '/api/v1/kiot/qr/san-sang' }, mcp: false, ai: 'read' },
  handler: async (ctx, i) => readyOf(ctx, (await loadQuay(txOf(ctx), ctx.tenant.id, i.quay)).chiNhanh),
});

interface Due { sale_no: string; branch: string; quay: string; date: string; status: string; amount: string; expires_at: Date | null }
/** Số tiền khách còn phải chuyển: phần chờ QR của đơn chờ, hoặc phần còn nợ của đơn đã lập. */
async function dueOf(ctx: ActionContext, ref: string): Promise<Due> {
  const r = (await sql<Due>`SELECT s.sale_no, q.chi_nhanh AS branch, q.code AS quay, to_char(s.business_date, 'YYYY-MM-DD') AS date, s.sale_status AS status, s.qr_expires_at AS expires_at,
      (CASE WHEN s.sale_status = 'awaiting_payment' THEN s.qr_total WHEN s.sale_status = 'voided' THEN 0 ELSE s.debt_total - ${collectedOf('s')} END)::text AS amount
    FROM kiot_sale s JOIN kiot_quay q ON q.id = s.quay_id AND q.tenant_id = s.tenant_id WHERE s.tenant_id = ${ctx.tenant.id}::bigint AND s.doc_ref = ${ref}`.execute(txOf(ctx))).rows[0];
  if (!r) throw Errors.notFound(`đơn bán ${ref}`);
  await assertCounterStaff(txOf(ctx), ctx.tenant.id, r.quay, ctx.actor.id);
  return { ...r, amount: money(r.amount) };
}
const BASE = '/api/v1/kiot/ban-hang/:sale_id/qr';

export const saleQrCodeAction = defineAction({
  id: 'kiot.sale.qr-code', title: 'Mã VietQR của đơn chờ chuyển khoản hoặc phần còn nợ', permission: 'kiot:ban-hang-lap', effect: 'read', idempotency: 'natural', branchOf: ofSale,
  input: z.object({ sale_id: SALE_ID }),
  output: z.object({ sale_no: z.string(), amount: z.string(), content: z.string(), /** chuỗi EMVCo để vẽ mã */ payload: z.string(), account, expires_at: z.string().nullable(), auto_check: z.boolean() }),
  expose: { http: { method: 'GET', path: `${BASE}/ma` }, mcp: false, ai: 'deny' },
  async handler(ctx, i) {
    const s = await dueOf(ctx, i.sale_id);
    if (!/[1-9]/.test(s.amount)) throw Errors.conflict(`Đơn ${s.sale_no} không còn tiền phải chuyển`, { code: 'QR_NOTHING_DUE' });
    const r = await readyOf(ctx, s.branch);
    if (!r.account) throw Errors.conflict(r.message, { code: `QR_${r.reason}` });
    const content = transferContent(s.sale_no, s.branch);
    let payload;
    try { payload = vietQr({ bin: r.account.bank_bin, account: r.account.account_number, amount: s.amount, content }); }
    catch (e) { throw Errors.validation((e as Error).message, { code: 'QR_AMOUNT' }); }
    return { sale_no: s.sale_no, amount: s.amount, content, payload, account: r.account, expires_at: s.status === 'awaiting_payment' ? s.expires_at?.toISOString() ?? null : null, auto_check: r.auto_check && s.status === 'awaiting_payment' };
  },
});

const checkOut = z.object({ /** off = chưa nối cổng; checking = ngân hàng chưa trả lời kịp, hỏi lại; none = chưa thấy; mismatch = có chuyển khoản đúng mã mà sai số tiền */ state: z.enum(['off', 'checking', 'none', 'mismatch', 'match', 'paid', 'closed']),
  message: z.string(), txn: z.object({ number: z.string(), amount: z.string(), time: z.string() }).nullable() });
async function look(ctx: ActionContext, ref: string): Promise<z.infer<typeof checkOut>> {
  const s = await dueOf(ctx, ref), none = { message: '', txn: null };
  if (s.status === 'voided') return { state: 'closed', ...none };
  if (!/[1-9]/.test(s.amount)) return { state: 'paid', ...none };
  // phần còn nợ thì thu ngân thu ở màn Thu nợ: khoản QR cũ của chính đơn có thể trùng số tiền nên không tự khớp
  if (s.status !== 'awaiting_payment') return { state: 'off', ...none };
  const r = await readyOf(ctx, s.branch);
  if (!r.account || !r.auto_check) return { state: 'off', ...none };
  const m = (await findTransfer({ tenantId: ctx.tenant.id, branch: s.branch, bin: r.account.bank_bin, account: r.account.account_number, from: s.date, to: today() }, s.sale_no, s.amount))!;
  if (m === 'checking') return { state: 'checking', ...none };
  if (m.state === 'none') return { state: 'none', ...none };
  const vnd = (v: string) => Number(v).toLocaleString('vi-VN');
  return { state: m.state, txn: { number: m.txn.number || m.txn.id, amount: m.txn.amount, time: m.txn.time },
    message: m.state === 'match' ? '' : `Khách chuyển ${vnd(m.txn.amount)}đ, đơn cần ${vnd(s.amount)}đ: kiểm lại với khách, chưa ghi nhận đã trả` };
}

export const saleQrStatusAction = defineAction({
  id: 'kiot.sale.qr-status', title: 'Tiền chuyển khoản của đơn đã về chưa', permission: 'kiot:ban-hang-lap', effect: 'read', idempotency: 'natural', branchOf: ofSale,
  input: z.object({ sale_id: SALE_ID }), output: checkOut,
  expose: { http: { method: 'GET', path: BASE }, mcp: false, ai: 'read' },
  handler: (ctx, i) => look(ctx, i.sale_id),
});

export const saleQrCheckAction = defineAction({
  id: 'kiot.sale.qr-check', title: 'Ghi nhận tiền chuyển khoản mà ngân hàng đã báo có', permission: 'kiot:ban-hang-lap', effect: 'write', idempotency: 'required', sideEffects: ['documents'], branchOf: ofSale,
  input: z.object({ sale_id: SALE_ID }), output: z.object({ check: checkOut, sale: saleOut.nullable() }),
  expose: { http: { method: 'POST', path: `${BASE}/kiem` }, mcp: false, ai: 'deny' },
  evidence: { objectType: SALE_DOC_TYPE, objectId: (i) => i.sale_id },
  async handler(ctx, i) {
    const s = await dueOf(ctx, i.sale_id), check = await look(ctx, i.sale_id);
    if (check.state !== 'match') return { check, sale: null };
    return { check, sale: await receive(ctx, { sale_id: i.sale_id, amount: s.amount, payment_ref: check.txn!.number.slice(0, 100) }, 'bank') };
  },
});

const txn = z.object({ id: z.string(), number: z.string(), time: z.string(), amount: z.string(), description: z.string(), status: z.string(), direction: z.string(), customer: z.string(), account: z.string(), virtual_account: z.string(), branch: z.string(), terminal: z.string(), method: z.string(), detail_url: z.string() });
export const bankTxnListAction = defineAction({
  id: 'kiot.bank-txn.list', title: 'Giao dịch thanh toán của tài khoản nhận tiền', permission: 'kiot:ban-hang-lap', effect: 'read', idempotency: 'natural', branchOf: ofQuay,
  input: z.object({ quay: QUAY, from: DAY, to: DAY, page: z.coerce.number().int().min(0).max(100_000).default(0), size: z.coerce.number().int().min(1).max(100).default(50) }),
  output: z.object({ rows: z.array(txn), total: z.number(), page: z.number(), size: z.number(), gateway: z.string() }),
  expose: { http: { method: 'GET', path: '/api/v1/kiot/giao-dich-ngan-hang' }, mcp: false, ai: 'read' },
  async handler(ctx, i) {
    if (i.from > i.to) throw Errors.validation('Từ ngày phải nhỏ hơn hoặc bằng Đến ngày', { code: 'DATE_RANGE', field: 'from' });
    if (i.to > today()) throw Errors.validation('Đến ngày không được sau hôm nay', { code: 'DATE_RANGE', field: 'to' });
    const quay = await loadQuay(txOf(ctx), ctx.tenant.id, i.quay);
    await assertCounterStaff(txOf(ctx), ctx.tenant.id, quay.code, ctx.actor.id);
    const r = await readyOf(ctx, quay.chiNhanh);
    if (!r.account) throw Errors.conflict(r.message, { code: `QR_${r.reason}` });
    const p = await listTxns({ tenantId: ctx.tenant.id, branch: quay.chiNhanh, bin: r.account.bank_bin, account: r.account.account_number, from: i.from, to: i.to, page: i.page, size: i.size }), g = bankGateway();
    return { rows: p.rows.map((x) => ({ ...x, detail_url: g?.detailUrl?.(x.id) ?? '' })), total: p.total, page: i.page, size: i.size, gateway: r.gateway };
  },
});
