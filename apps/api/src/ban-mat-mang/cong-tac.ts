// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-28 10:36 PM Johnny Chu - Chu Hoàng Anh] P-OFF-MAY-CHU — công tắc bán khi mất mạng của cửa hàng, mặc định tắt (ADR-0007 bổ sung 28/12). Tắt thì không cấp gói và dải số mới; đơn đã lập vẫn gửi bù được.
import { z } from 'zod';
import { defineAction, type ActionContext } from '@bizcity/platform/core/actions';
import { Errors } from '@bizcity/platform/core/errors';
import { setSetting } from '@bizcity/platform/core/settings';
import { OFFLINE_SALE_KEY, switchOn } from '../ban-hang/cai-dat.js';

type Db = Parameters<typeof switchOn>[0];
export const BASE = '/api/v1/kiot/ban-mat-mang';
export const offlineOn = (ctx: Pick<ActionContext, 'data' | 'tenant'>): Promise<boolean> => switchOn(ctx.data.tx as unknown as Db, ctx.tenant.id, OFFLINE_SALE_KEY);
export async function assertOfflineOn(ctx: Pick<ActionContext, 'data' | 'tenant'>): Promise<void> {
  if (!(await offlineOn(ctx))) throw Errors.conflict('Cửa hàng chưa bật bán khi mất mạng', { code: 'OFFLINE_OFF', hint: 'Người có quyền sửa cấu hình bật ở màn Thiết lập' });
}

const out = z.object({ on: z.boolean() });
export const offlineRuleGetAction = defineAction({
  id: 'kiot.offline.rule.get', title: 'Xem công tắc bán khi mất mạng', permission: 'kiot:cau-hinh-xem', effect: 'read', idempotency: 'natural',
  input: z.object({}), output: out, expose: { http: { method: 'GET', path: `${BASE}/cong-tac` }, mcp: false, ai: 'read' },
  handler: async (ctx) => ({ on: await offlineOn(ctx) }),
});
export const offlineRuleSetAction = defineAction({
  id: 'kiot.offline.rule.set', title: 'Bật tắt bán khi mất mạng', permission: 'kiot:cau-hinh-sua', effect: 'write', idempotency: 'required', sideEffects: ['settings'],
  input: z.object({ on: z.boolean(), reason: z.string().trim().min(3).max(500) }), output: out, expose: { http: { method: 'PUT', path: `${BASE}/cong-tac` }, mcp: false, ai: 'deny' },
  async handler(ctx, i) {
    await setSetting(ctx.data.tx as unknown as Db, { tenantId: ctx.tenant.id, actor: ctx.actor.id, can: (p) => ctx.can(p as `${string}:${string}`) }, OFFLINE_SALE_KEY, { value: i.on ? 'on' : 'off', reason: i.reason });
    return { on: await offlineOn(ctx) };
  },
});
