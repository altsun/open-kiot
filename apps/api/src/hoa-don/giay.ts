// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 08:47 PM Johnny Chu - Chu Hoàng Anh] P5-HDDT-GK — bản PDF và gửi email của hoá đơn đã có số (open-pos@104b3075:includes/class-tgs-pos-einvoice-rest.php:57-64; class-tgs-pos-einvoice-thao-tac-rest.php:94). PDF và thư do nhà cung cấp làm, Kiot không tự vẽ hoá đơn.
import { z } from 'zod';
import { defineAction, type ActionContext } from '@bizcity/platform/core/actions';
import { Errors } from '@bizcity/platform/core/errors';
import { validEmail } from '@open-kiot/retail-kernel';
import { SALE_DOC_TYPE } from '@open-kiot/module-ban-hang';
import { saleBranch } from '../ban-hang/doc.js';
import type { Tx } from '../ban-hang/nap.js';
import { SALE } from './actions.js';
import { loadAdjustment } from './dieu-chinh.js';
import { shortWait } from './cho-ngan.js';
import { CALL_TIMEOUT_MS, defaultProvider, InvoiceRejected, within, type InvoiceProvider } from './nha-cung-cap.js';
import { queueMail } from './thu.js';
import { review, type EinvoiceRow } from './xem-truoc.js';

const no = (code: string, m: string) => Errors.conflict(m, { code });
const RETURN_NO = z.string().regex(/^[A-Z0-9_.-]{1,40}$/).optional();

/** Hoá đơn đã có số của đơn, hoặc hoá đơn điều chỉnh của một phiếu trả của chính đơn đó, kèm nhà cung cấp đã phát hành nó. */
async function issued(ctx: ActionContext, i: { sale_id: string; return_no?: string }) {
  const tx = ctx.data.tx as unknown as Tx, t = ctx.tenant.id;
  let row: EinvoiceRow | null;
  if (i.return_no) {
    const a = await loadAdjustment(tx, t, ctx.actor.id, i.return_no);
    if (a.h.sale_ref !== i.sale_id) throw Errors.notFound(`phiếu trả ${i.return_no} của đơn này`);
    row = a.row;
  } else row = (await review(tx, t, i.sale_id, ctx.actor.id)).row;
  if (!row?.invoice_no) throw no('EINVOICE_NO_NUMBER', 'Hoá đơn chưa có số');
  const p = defaultProvider(t);
  if (!p || p.name !== row.provider) throw no('NO_PROVIDER', 'Chưa nối nhà cung cấp đã phát hành hoá đơn này');
  return { tx, t, row, p };
}
const PDF_WAIT_MS = 2_000;
// [2026-12-28 09:04 AM Johnny Chu - Chu Hoàng Anh] L3-THU-NGOAI-GD — nhà cung cấp chậm thì trả lời ngay là đang lấy, màn hỏi lại; không giữ giao dịch chờ họ
async function fetchPdf(t: string, p: InvoiceProvider, invoiceNo: string): Promise<Uint8Array | null> {
  const r = await shortWait(`pdf:${t}:${p.name}:${invoiceNo}`, () => within(CALL_TIMEOUT_MS, p.pdf(invoiceNo)), PDF_WAIT_MS).catch((e: unknown) => {
    if (e instanceof InvoiceRejected) throw no(e.code, e.message);
    throw Errors.notReady('Nhà cung cấp chưa trả lời: thử lại sau', { code: 'PROVIDER_UNAVAILABLE' });
  });
  if (!r.done) throw no('PDF_PENDING', 'Nhà cung cấp đang chuẩn bị bản PDF: bấm xem lại sau ít giây');
  return r.value;
}

export const einvoicePdfAction = defineAction({
  id: 'kiot.einvoice.pdf', title: 'Xem bản PDF của hoá đơn', permission: 'kiot:hoa-don-xem', effect: 'read', idempotency: 'natural',
  input: z.object({ sale_id: SALE, /** Có thì là hoá đơn điều chỉnh của phiếu trả này. */ return_no: RETURN_NO }),
  output: z.object({ filename: z.string(), content_type: z.string(), /** base64 */ content: z.string() }),
  expose: { http: { method: 'GET', path: '/api/v1/kiot/hoa-don/don/:sale_id/pdf' }, mcp: false, ai: 'deny' },
  branchOf: (ctx, i) => saleBranch(ctx.data.tx as unknown as Tx, ctx.tenant.id, i.sale_id),
  async handler(ctx, i) {
    const { t, row, p } = await issued(ctx, i), bytes = await fetchPdf(t, p, row.invoice_no);
    if (!bytes?.length) throw no('PDF_MISSING', `Nhà cung cấp không có bản PDF của hoá đơn ${row.invoice_no}`);
    return { filename: `hoa-don${i.return_no ? '-dieu-chinh' : ''}-${row.invoice_no.replace(/[^A-Za-z0-9_-]/g, '-')}.pdf`, content_type: 'application/pdf', content: Buffer.from(bytes).toString('base64') };
  },
});

export const einvoiceEmailAction = defineAction({
  id: 'kiot.einvoice.email', title: 'Gửi hoá đơn cho khách qua email', permission: 'kiot:hoa-don-lap', effect: 'write', idempotency: 'required', sideEffects: ['documents'],
  input: z.object({ sale_id: SALE, emails: z.array(z.string().trim().max(200)).min(1).max(10) }), output: z.object({ emails: z.array(z.string()) }),
  expose: { http: { method: 'POST', path: '/api/v1/kiot/hoa-don/don/:sale_id/email' }, mcp: false, ai: 'deny' },
  branchOf: (ctx, i) => saleBranch(ctx.data.tx as unknown as Tx, ctx.tenant.id, i.sale_id),
  evidence: { objectType: SALE_DOC_TYPE, objectId: (i) => i.sale_id },
  async handler(ctx, i) {
    const emails = [...new Set(i.emails.filter(Boolean))], bad = emails.filter((e) => !validEmail(e));
    if (!emails.length) throw Errors.validation('Nhập ít nhất một email', { code: 'EMAIL_EMPTY' });
    if (bad.length) throw Errors.validation(`Email không hợp lệ: ${bad.join(', ')}`, { code: 'EMAIL_INVALID' });
    const { tx, t, row } = await issued(ctx, i);
    if (row.state !== 'done') throw no('EINVOICE_NOT_DONE', 'Hoá đơn chưa được cơ quan thuế nhận: chưa gửi cho khách');
    await queueMail(tx, t, row.id, emails, ctx.actor.name); // vòng nền gửi (thu.ts); kết quả ở nhật ký và ô thư của hộp hoá đơn
    return { emails };
  },
});
