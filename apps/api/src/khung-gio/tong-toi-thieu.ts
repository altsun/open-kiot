// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 06:53 PM Johnny Chu - Chu Hoàng Anh] P5-TT — không ra đơn dưới tổng tối thiểu, mặc định 1.000đ. Xét tổng tiền hàng sau khuyến mại, đổi điểm và voucher cửa hàng; hàng trả đối trừ và voucher hãng là cách trả tiền nên không trừ (open-pos@104b3075:functions/ajax/class-tgs-pos-ajax-order.php:339, 390-392).
import { z } from 'zod';
import { defineAction, type ActionContext } from '@bizcity/platform/core/actions';
import { Errors } from '@bizcity/platform/core/errors';
import { getSetting, setSetting } from '@bizcity/platform/core/settings';
import { SCALE, toScaled } from '@open-kiot/retail-kernel';
import { MIN_TOTAL_KEY } from '../ban-hang/cai-dat.js';

type Db = Parameters<typeof getSetting>[0];
const PATH = '/api/v1/kiot/cai-dat/don-toi-thieu', DEFAULT = 1000, MAX = 1_000_000;
const out = z.object({ min_total: z.number().int().describe('0 = tắt') });
/** Giá trị lạ thì về mặc định. */
const read = async (ctx: Pick<ActionContext, 'data' | 'tenant'>): Promise<number> => {
  const v = Number((await getSetting(ctx.data.tx as unknown as Db, ctx.tenant.id, MIN_TOTAL_KEY)).value);
  return Number.isInteger(v) && v >= 0 && v <= MAX ? v : DEFAULT;
};

export async function assertMinTotal(ctx: Pick<ActionContext, 'data' | 'tenant'>, total: string): Promise<void> {
  const min = await read(ctx);
  if (toScaled(total, SCALE.money) >= toScaled(String(min), SCALE.money)) return;
  throw Errors.validation(`Không ra được đơn: tổng thanh toán phải từ ${min.toLocaleString('vi-VN')}đ trở lên. Đơn chỉ có hàng tặng thì thêm ít nhất một món có tiền rồi thanh toán lại`, { code: 'BELOW_MIN_TOTAL', min: String(min), total });
}

export const minTotalGetAction = defineAction({
  id: 'kiot.min-total.get', title: 'Xem tổng đơn tối thiểu', permission: 'kiot:cau-hinh-xem', effect: 'read', idempotency: 'natural',
  input: z.object({}), output: out, expose: { http: { method: 'GET', path: PATH }, mcp: false, ai: 'read' },
  handler: async (ctx) => ({ min_total: await read(ctx) }),
});

export const minTotalSetAction = defineAction({
  id: 'kiot.min-total.set', title: 'Đổi tổng đơn tối thiểu', permission: 'kiot:cau-hinh-sua', effect: 'write', idempotency: 'required', sideEffects: ['settings'],
  input: z.object({ min_total: z.number().int().min(0).max(MAX) }), output: out, expose: { http: { method: 'PUT', path: PATH }, mcp: false, ai: 'deny' },
  async handler(ctx, i) {
    await setSetting(ctx.data.tx as unknown as Db, { tenantId: ctx.tenant.id, actor: ctx.actor.id, can: (p) => ctx.can(p as `${string}:${string}`) }, MIN_TOTAL_KEY, { value: i.min_total, reason: 'Đổi ở màn Thiết lập' });
    return { min_total: await read(ctx) };
  },
});
