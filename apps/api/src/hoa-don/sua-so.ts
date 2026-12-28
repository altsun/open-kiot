// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 05:52 PM Johnny Chu - Chu Hoàng Anh] P5-HDDT-SS — tra lại số theo mã giao dịch, gắn số đã lập bù bên nhà cung cấp, tự ghi số thay thế và ngày hoá đơn (open-pos react/src/features/einvoice/TaxActionDialogs.tsx). Hệ cũ hỏi mật khẩu chung; ở đây là quyền riêng kèm lý do.
import { z } from 'zod';
import { sql } from 'kysely';
import { defineAction, type ActionContext } from '@bizcity/platform/core/actions';
import { Errors } from '@bizcity/platform/core/errors';
import { invoiceBuyerName } from '@open-kiot/retail-kernel';
import { SALE_DOC_TYPE } from '@open-kiot/module-ban-hang';
import { saleBranch } from '../ban-hang/doc.js';
import type { Tx } from '../ban-hang/nap.js';
import { assertBookOpen } from '../khoa-so/chan.js';
import { einvoiceOut, ended, lockSale, SALE, show } from './actions.js';
import { amend, numberHolder, queueSearch, saveDraft, writeLog } from './ghi.js';
import { defaultProvider } from './nha-cung-cap.js';
import { allZ, issuerOf, review, totalsOf } from './xem-truoc.js';

const PATH = '/api/v1/kiot/hoa-don/don/:sale_id', NO = z.string().trim().toUpperCase().regex(/^[A-Z0-9/_-]{3,40}$/, 'Số hoá đơn chỉ gồm chữ, số và dấu gạch');
const reason = z.string().trim().min(3).max(300), no = (code: string, m: string) => Errors.conflict(m, { code });
const common = { output: einvoiceOut, effect: 'write', idempotency: 'required', sideEffects: ['documents'] as ('documents')[],
  branchOf: (ctx: ActionContext, i: { sale_id: string }) => saleBranch(ctx.data.tx as unknown as Tx, ctx.tenant.id, i.sale_id), evidence: { objectType: SALE_DOC_TYPE, objectId: (i: { sale_id: string }) => i.sale_id } } as const;
const open = async (ctx: ActionContext, ref: string) => {
  const tx = ctx.data.tx as unknown as Tx, t = ctx.tenant.id, s = await lockSale(tx, t, ref), r = await review(tx, t, ref, ctx.actor.id);
  await assertBookOpen(tx, t, { sales: [s!.id] });
  if ((await issuerOf(tx, t)) !== 'kiot') throw no('EINVOICE_OFF', 'Kiot không phải nơi phát hành hoá đơn của cửa hàng');
  return { tx, t, s: s!, ...r, end: async () => show(ctx, await review(tx, t, ref, ctx.actor.id)) };
};

export const einvoiceLookupAction = defineAction({
  ...common, id: 'kiot.einvoice.lookup', title: 'Tra số hoá đơn theo mã giao dịch cũ', permission: 'kiot:hoa-don-lap', input: z.object({ sale_id: SALE }),
  expose: { http: { method: 'POST', path: `${PATH}/tra-so` }, mcp: false, ai: 'deny' },
  async handler(ctx, i) {
    const { tx, t, row, end } = await open(ctx, i.sale_id);
    if (row?.state !== 'issue_error') throw no('NOTHING_TO_LOOKUP', 'Chỉ tra số khi hoá đơn lỗi phát hành');
    await queueSearch(tx, row.id, 'lookup');
    await writeLog(tx, t, row.id, { step: 'request', outcome: 'lookup', actor: ctx.actor.name });
    return end();
  },
});

export const einvoiceAttachAction = defineAction({
  ...common, id: 'kiot.einvoice.attach', title: 'Gắn số hoá đơn đã lập bên nhà cung cấp', permission: 'kiot:hoa-don-lap', input: z.object({ sale_id: SALE, invoice_no: NO }),
  expose: { http: { method: 'POST', path: `${PATH}/gan-so` }, mcp: false, ai: 'deny' },
  async handler(ctx, i) {
    const { tx, t, s, sale, row, lines, buyer, end } = await open(ctx, i.sale_id);
    if (!ended(sale.sale_status) || allZ(lines)) throw no('NOTHING_TO_ATTACH', `Đơn ${sale.sale_no} không có hoá đơn để gắn`);
    if (row && row.state !== 'issue_error') throw no('EINVOICE_ISSUED', `Hoá đơn của đơn ${sale.sale_no} đang gửi hoặc đã có số`);
    let id = row?.id;
    if (!id) {
      const provider = defaultProvider(t), sent = lines.filter((l) => l.send).map(({ sku: _s, is_gift: _g, under24: _u, parent_unknown: _p, send: _n, lock: _l, ...l }) => l);
      if (!provider) throw no('NO_PROVIDER', 'Chưa nối nhà cung cấp hoá đơn điện tử');
      id = await saveDraft(tx, t, { saleId: s.id, state: 'queued', provider: provider.name, buyer: { ...buyer, name: invoiceBuyerName(buyer.name) }, skip: [], lines: sent, ...totalsOf(sent), by: ctx.actor });
    }
    await queueSearch(tx, id, 'attach', i.invoice_no);
    await writeLog(tx, t, id, { step: 'request', outcome: 'attach', message: i.invoice_no, actor: ctx.actor.name });
    return end();
  },
});

export const einvoiceAmendAction = defineAction({
  ...common, id: 'kiot.einvoice.amend', title: 'Tự ghi số hoặc ngày hoá đơn', permission: 'kiot:hoa-don-sua',
  input: z.object({ sale_id: SALE, invoice_no: NO.optional(), invoice_date: z.iso.date().optional(), reason }),
  expose: { http: { method: 'POST', path: `${PATH}/sua-so` }, mcp: false, ai: 'deny' },
  async handler(ctx, i) {
    if (i.invoice_no === undefined && i.invoice_date === undefined) throw Errors.validation('Phải nhập số hoặc ngày hoá đơn', { code: 'NOTHING_TO_AMEND' });
    const { tx, t, sale, row, end } = await open(ctx, i.sale_id);
    if (!row || !['done', 'cqt_error', 'issue_error'].includes(row.state)) throw no('EINVOICE_NOT_AMENDABLE', `Đơn ${sale.sale_no} chưa có hoá đơn để sửa`);
    const to = i.invoice_no ?? row.invoice_no, today = (await sql<{ d: string }>`SELECT to_char(now() AT TIME ZONE 'Asia/Ho_Chi_Minh', 'YYYY-MM-DD') AS d`.execute(tx)).rows[0]!.d, date = i.invoice_date ?? row.invoice_date ?? today;
    if (!to) throw no('EINVOICE_NO_NUMBER', 'Hoá đơn chưa có số: nhập số trước');
    if (date > today) throw Errors.validation('Ngày hoá đơn sau hôm nay', { code: 'DATE_FUTURE', field: 'invoice_date' });
    const holder = await numberHolder(tx, t, to, row.id);
    if (holder) throw no('INVOICE_NO_USED', `Hoá đơn ${to} đang ghi ở chứng từ ${holder}`);
    // số tự ghi cho hoá đơn chưa có số thì còn phải gửi cơ quan thuế; hoá đơn thay thế đã lập xong ở nhà cung cấp; chỉ sửa ngày thì trạng thái giữ nguyên
    const state = row.state === 'issue_error' ? 'issued' : i.invoice_no !== undefined && to !== row.invoice_no ? 'done' : (row.state as 'done' | 'cqt_error');
    await amend(tx, row.id, { no: to, date, state });
    const change = [to === row.invoice_no ? '' : `số ${row.invoice_no || '(chưa có)'} → ${to}`, date === row.invoice_date ? '' : `ngày ${row.invoice_date ?? '(chưa có)'} → ${date}`].filter(Boolean).join(', ');
    await writeLog(tx, t, row.id, { step: 'request', outcome: 'amend', message: `${change || 'không đổi'}. Lý do: ${i.reason}`, actor: ctx.actor.name });
    return end();
  },
});
