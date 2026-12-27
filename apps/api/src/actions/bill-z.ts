// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 01:50 PM Johnny Chu - Chu Hoàng Anh] L2-Z — chuyển dòng 0đ của đơn đã bán sang bill Z (nút "Chuyển sang bill Z" của POS). Dòng 0đ không có doanh thu, thuế: tiền của đơn không đổi.
import { z } from 'zod';
import { defineAction } from '@bizcity/platform/core/actions';
import { SALE_DOC_TYPE } from '@open-kiot/module-ban-hang';
import { moveLineToZ } from '../ban-hang/bill-z.js';
import { readSale, saleBranch } from '../ban-hang/doc.js';
import type { Tx } from '../ban-hang/nap.js';
import { saleOut } from './ban-hang-doc.js';

export const saleMoveToZAction = defineAction({
  id: 'kiot.sale.move-to-z', title: 'Chuyển dòng 0đ của đơn sang bill Z',
  permission: 'kiot:ban-hang-lap', effect: 'write', idempotency: 'required', sideEffects: ['documents'],
  input: z.object({ sale_id: z.string().regex(/^kiot\.sale:[0-9A-HJKMNP-TV-Z]{26}$/), line_key: z.string().regex(/^[A-Za-z0-9_.-]{1,64}$/) }),
  output: saleOut,
  expose: { http: { method: 'POST', path: '/api/v1/kiot/ban-hang/:sale_id/dong/:line_key/bill-z' }, mcp: false, ai: 'deny' },
  branchOf: (ctx, i) => saleBranch(ctx.data.tx as unknown as Tx, ctx.tenant.id, i.sale_id),
  evidence: { objectType: SALE_DOC_TYPE, objectId: (_i, o) => o.sale_id },
  async handler(ctx, i) {
    const tx = ctx.data.tx as unknown as Tx;
    await readSale(tx, ctx.tenant.id, i.sale_id, ctx.actor.id); // có đơn, người gọi được đứng quầy đó
    await moveLineToZ(tx, ctx.tenant.id, i.sale_id, i.line_key, ctx.actor);
    return readSale(tx, ctx.tenant.id, i.sale_id, ctx.actor.id);
  },
});
