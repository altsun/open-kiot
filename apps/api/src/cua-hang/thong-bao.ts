// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 08:18 PM Johnny Chu - Chu Hoàng Anh] P5-NHAC — chuông của máy bán: dùng bảng và hàm thông báo của lõi, chỉ khác quyền gọi (action core.notify.* cần documents:read mà vai của Kiot không có, cấp quyền đó thì rộng quá).
import { z } from 'zod';
import { defineAction, type ActionContext } from '@bizcity/platform/core/actions';
import { Errors } from '@bizcity/platform/core/errors';
import { audiencesOf, markNotificationsRead, myNotifications } from '@bizcity/platform/core/notify';

const PATH = '/api/v1/kiot/thong-bao';
const item = z.object({ id: z.string(), source: z.string(), title: z.string(), body: z.string().nullable(), link: z.string().nullable(), createdAt: z.string(), read: z.boolean() });
const me = (ctx: ActionContext): string => {
  const id = /^user:(\d{1,18})$/.exec(ctx.actor.id)?.[1];
  if (!id) throw Errors.forbidden('Chỉ người dùng mới có chuông thông báo');
  return id;
};

export const notificationListAction = defineAction({
  id: 'kiot.notification.mine', title: 'Thông báo ở máy bán', permission: 'kiot:ban-hang-xem', effect: 'read', idempotency: 'natural',
  input: z.object({}), output: z.object({ items: z.array(item), unread: z.number().int() }), expose: { http: { method: 'GET', path: PATH }, mcp: false, ai: 'deny' },
  handler: async (ctx) => myNotifications(ctx.data.tx, ctx.tenant.id, me(ctx), await audiencesOf(ctx.data.tx, ctx.tenant.id, ctx.can)),
});

export const notificationReadAction = defineAction({
  id: 'kiot.notification.read', title: 'Đánh dấu thông báo đã đọc', permission: 'kiot:ban-hang-xem', effect: 'write', idempotency: 'natural', sideEffects: ['settings'],
  input: z.object({ ids: z.array(z.string().regex(/^\d{1,18}$/)).min(1).max(100) }), output: z.object({ marked: z.number().int() }), expose: { http: { method: 'POST', path: `${PATH}/da-doc` }, mcp: false, ai: 'deny' },
  handler: async (ctx, i) => ({ marked: await markNotificationsRead(ctx.data.tx, ctx.tenant.id, me(ctx), await audiencesOf(ctx.data.tx, ctx.tenant.id, ctx.can), i.ids) }),
});
