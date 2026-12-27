// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 12:36 PM Johnny Chu - Chu Hoàng Anh] L4-TON — phần chung của các action đọc tồn kho: phạm vi kho, quyền, đường dẫn.
import { z } from 'zod';
import type { ActionContext } from '@bizcity/platform/core/actions';
import type { Tx } from '../ban-hang/nap.js';
import { phamVi } from './nap.js';

export const noi = { chi_nhanh: z.string().regex(/^([A-Z0-9_.-]{1,20})?$/).optional(), kho: z.string().regex(/^[A-Z0-9_.-]{1,20}$/).optional().describe('Bỏ trống = mọi kho của chi nhánh; kho tổng phải nêu mã') };
export const doc = { permission: 'kiot:ton-kho-xem' as const, effect: 'read' as const, idempotency: 'natural' as const };
export const get = (path: string) => ({ http: { method: 'GET' as const, path: `/api/v1/kiot/ton-kho/${path}` }, mcp: true, ai: 'read' as const });
export const mo = async (ctx: ActionContext, i: { kho?: string | undefined; chi_nhanh?: string | undefined }) => {
  const tx = ctx.data.tx as unknown as Tx;
  return { tx, t: ctx.tenant.id, v: await phamVi(tx, ctx.tenant.id, ctx.branchScope, i) };
};
