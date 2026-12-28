// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 11:39 AM Johnny Chu - Chu Hoàng Anh] L2-DH — `kiot.exchange.create`: đổi hàng tại quầy = phiếu trả (không chi tiền) + đơn mới đối trừ phiếu trả, MỘT giao dịch: một bên lỗi thì không ghi gì.
//   Theo open-ketoan@e387cf7f4:modules/pos/api/actions/exchange-create.ts: quyền trả hàng là đủ; khách của đơn mới là khách của đơn gốc; đơn mới ≥ tiền hàng trả.
//   Trả trước rồi mới bán, nên món vừa trả lại về kho trước khi đơn mới trừ kho.
import { z } from 'zod';
import { defineAction } from '@bizcity/platform/core/actions';
import { Errors } from '@bizcity/platform/core/errors';
import { SALE_DOC_TYPE, saleDocRef } from '@open-kiot/module-ban-hang';
import { confirmSale, newSaleKey, price } from '../ban-hang/lap-don.js';
import { canTru } from '../kho-qua/kho.js';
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
    await lockVouchers(ctx.data.tx as unknown as Tx, ctx.tenant.id, [...(input.order.vouchers ?? []), ...(input.order.promo?.coupons ?? [])], s.id); // khoá mã trước kho, cùng thứ tự với bán
    // [2026-12-27 07:35 PM Johnny Chu - Chu Hoàng Anh] L2-KM5 — tính tiền TRƯỚC phiếu trả, cùng tồn kho, lô và hạn mức với lúc báo giá; tính sau thì hàng vừa trả làm khuyến mại đổi, báo giá lại bao nhiêu lần cũng lệch.
    //   Điểm bị trừ lại, voucher bị thu hồi vì phiếu trả thì bước ghi (recordRedeem, recordVouchers) kiểm lại và từ chối cả giao dịch.
    const order = { ...input.order, quay: input.quay, partner_code: buyer.code, partner_name: buyer.name }, priced = await price(ctx, order, true);
    const ret = await createReturn(ctx, { ...input.return, quay: input.quay, refund_method: 'DOI_TRU' },
      { saleDocRef: saleDocRef(key), stock: canTru(priced.quay, priced.quote.lines) });
    const sale = await confirmSale(ctx, order,
      { key, credit: ret.out.total, returnId: ret.id, returnDocRef: ret.out.return_id, buyer }, priced);
    return { return: ret.out, sale };
  },
});
