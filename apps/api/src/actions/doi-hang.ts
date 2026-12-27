// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 11:39 AM Johnny Chu - Chu Hoàng Anh] L2-DH — `kiot.exchange.create`: đổi hàng tại quầy = phiếu trả (không chi tiền) + đơn mới đối trừ phiếu trả, MỘT giao dịch: một bên lỗi thì không ghi gì.
//   Theo open-ketoan@e387cf7f4:modules/pos/api/actions/exchange-create.ts: quyền trả hàng là đủ; khách của đơn mới là khách của đơn gốc; đơn mới ≥ tiền hàng trả.
//   Trả trước rồi mới bán, nên món vừa trả lại về kho trước khi đơn mới trừ kho.
import { z } from 'zod';
import { defineAction } from '@bizcity/platform/core/actions';
import { Errors } from '@bizcity/platform/core/errors';
import { SALE_DOC_TYPE, saleDocRef } from '@open-kiot/module-ban-hang';
import { confirmSale, newSaleKey } from '../ban-hang/lap-don.js';
import { createReturn } from '../ban-hang/lap-phieu-tra.js';
import { quayBranch, type Tx } from '../ban-hang/nap.js';
import { loadSale } from '../ban-hang/tra-hang-nap.js';
import { lockVouchers } from '../voucher/tren-don.js';
import { confirmIn, confirmOut } from './ban-hang.js';
import { createIn, createOut } from './tra-hang.js';

export const exchangeCreateAction = defineAction({
  id: 'kiot.exchange.create', title: 'Đổi hàng, thu phần chênh',
  permission: 'kiot:tra-hang-lap', effect: 'write', idempotency: 'required', sideEffects: ['documents'],
  input: z.object({
    quay: confirmIn.shape.quay,
    return: createIn.omit({ quay: true, refund_method: true }),
    /** Đơn mới. `payments` chỉ là tiền khách trả thêm; phần đối trừ máy chủ tự tính. Có gửi khách thì phải đúng khách đơn gốc. */
    order: confirmIn.omit({ quay: true, partner_name: true, partner_phone: true }),
  }),
  output: z.object({ return: createOut, sale: confirmOut }),
  expose: { http: { method: 'POST', path: '/api/v1/kiot/doi-hang', status: 201 }, mcp: false, ai: 'deny' },
  branchOf: (ctx, input) => quayBranch(ctx.data.tx as unknown as Tx, ctx.tenant.id, input.quay),
  evidence: { objectType: SALE_DOC_TYPE, objectId: (_i, o) => o.sale.sale_id },
  async handler(ctx, input) {
    const s = await loadSale(ctx.data.tx as unknown as Tx, ctx.tenant.id, input.return.sale_no, true);
    if (input.order.partner_code !== undefined && input.order.partner_code !== s.partner_code) {
      throw Errors.validation('Đổi hàng: khách của đơn mới phải là khách của đơn gốc', { code: 'EXCHANGE_CUSTOMER', expected: s.partner_code });
    }
    const buyer = { code: s.partner_code, name: s.partner_name, phone: s.partner_phone };
    const key = newSaleKey();
    await lockVouchers(ctx.data.tx as unknown as Tx, ctx.tenant.id, [...(input.order.vouchers ?? []), ...(input.order.promo?.coupons ?? [])]); // khoá mã trước kho, cùng thứ tự với bán
    const ret = await createReturn(ctx, { ...input.return, quay: input.quay, refund_method: 'DOI_TRU' },
      { saleDocRef: saleDocRef(key), itemIds: input.order.lines.map((l) => l.item_id) });
    const sale = await confirmSale(ctx, { ...input.order, quay: input.quay, partner_code: buyer.code, partner_name: buyer.name },
      { key, credit: ret.out.total, returnId: ret.id, returnDocRef: ret.out.return_id, buyer });
    return { return: ret.out, sale };
  },
});
