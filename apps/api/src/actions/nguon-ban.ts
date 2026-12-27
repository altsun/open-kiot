// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 01:40 PM Johnny Chu - Chu Hoàng Anh] L2-NB — nguồn bán (open-ketoan modules/pos/api/actions/channel-*.ts) và sửa ghi chú đơn đã lập (open-pos class-tgs-pos-ajax-order.php:8681). Ghi chú là việc nội bộ: không đổi tiền, không gửi lại Kế toán.
import { z } from 'zod';
import { defineAction, type ActionContext } from '@bizcity/platform/core/actions';
import { SALE_DOC_TYPE } from '@open-kiot/module-ban-hang';
import { readSale, saleBranch } from '../ban-hang/doc.js';
import { saveSource, saleSources, setSaleNote, usedSources } from '../ban-hang/nguon-ban.js';
import type { Tx } from '../ban-hang/nap.js';
import { assertBookOpen } from '../khoa-so/chan.js';

const PATH = '/api/v1/kiot/nguon-ban';
const CODE = z.string().trim().regex(/^[A-Z0-9_]{1,32}$/, 'Mã nguồn bán: chữ in hoa không dấu, số, gạch dưới, tối đa 32 ký tự');
const body = { name: z.string().trim().min(1, 'Chưa nhập tên nguồn bán').max(100), kind: z.enum(['online', 'offline']), sort_order: z.number().int().min(0).max(100_000).optional() };
const list = z.object({ items: z.array(z.object({ code: z.string(), name: z.string(), kind: z.string(), sort_order: z.number(), active: z.boolean(), used: z.boolean() })) });
const txOf = (ctx: ActionContext) => ctx.data.tx as unknown as Tx;
async function view(ctx: ActionContext) {
  const [xs, used] = [await saleSources(txOf(ctx), ctx.tenant.id), await usedSources(txOf(ctx), ctx.tenant.id)];
  return { items: xs.map((s) => ({ code: s.code, name: s.name, kind: s.kind, sort_order: s.sortOrder, active: s.active, used: used.has(s.code) })) };
}

export const saleSourceListAction = defineAction({
  id: 'kiot.sale-source.list', title: 'Danh sách nguồn bán',
  permission: 'kiot:ban-hang-xem', effect: 'read', idempotency: 'natural', input: z.object({}), output: list,
  expose: { http: { method: 'GET', path: PATH }, mcp: false, ai: 'read' },
  handler: (ctx) => view(ctx),
});

export const saleSourceCreateAction = defineAction({
  id: 'kiot.sale-source.create', title: 'Thêm nguồn bán',
  permission: 'kiot:cau-hinh-sua', effect: 'write', idempotency: 'required', sideEffects: ['settings'],
  input: z.object({ code: CODE, ...body }), output: list,
  expose: { http: { method: 'POST', path: PATH, status: 201 }, mcp: false, ai: 'deny' },
  async handler(ctx, i) { await saveSource(txOf(ctx), ctx.tenant.id, ctx.actor.id, i, true); return view(ctx); },
});

export const saleSourceUpdateAction = defineAction({
  id: 'kiot.sale-source.update', title: 'Sửa, ngừng dùng hoặc dùng lại nguồn bán',
  permission: 'kiot:cau-hinh-sua', effect: 'write', idempotency: 'required', sideEffects: ['settings'],
  input: z.object({ code: CODE, ...body, active: z.boolean().optional() }), output: list,
  expose: { http: { method: 'PUT', path: `${PATH}/:code` }, mcp: false, ai: 'deny' },
  async handler(ctx, i) { await saveSource(txOf(ctx), ctx.tenant.id, ctx.actor.id, i, false); return view(ctx); },
});

export const saleNoteSetAction = defineAction({
  id: 'kiot.sale.note-set', title: 'Sửa ghi chú đơn đã lập',
  permission: 'kiot:ban-hang-lap', effect: 'write', idempotency: 'required', sideEffects: ['documents'],
  input: z.object({ sale_id: z.string().regex(/^kiot\.sale:[0-9A-HJKMNP-TV-Z]{26}$/), note: z.string().trim().max(1000) }),
  output: z.object({ sale_id: z.string(), note: z.string(), changed: z.boolean() }),
  expose: { http: { method: 'PUT', path: '/api/v1/kiot/ban-hang/:sale_id/ghi-chu' }, mcp: false, ai: 'deny' },
  branchOf: (ctx, i) => saleBranch(txOf(ctx), ctx.tenant.id, i.sale_id),
  evidence: { objectType: SALE_DOC_TYPE, objectId: (_i, o) => o.sale_id },
  async handler(ctx, i) {
    await readSale(txOf(ctx), ctx.tenant.id, i.sale_id, ctx.actor.id); // có đơn, người gọi được đứng quầy đó
    await assertBookOpen(txOf(ctx), ctx.tenant.id, { sale: i.sale_id }); // P5-KSO
    return { sale_id: i.sale_id, note: i.note, changed: await setSaleNote(txOf(ctx), ctx.tenant.id, i.sale_id, i.note, ctx.actor) };
  },
});
