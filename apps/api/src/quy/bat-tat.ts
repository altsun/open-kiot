// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-28 02:37 AM Johnny Chu - Chu Hoàng Anh] L4-QUY-BAT — tắt, bật sổ quỹ két của một chi nhánh. ADAPT open-pos@104b3075:functions/class-tgs-pos-cash-fund-service.php:50-77: Open POS đổi bằng option WordPress, Kiot bằng quyền sửa cấu hình.
import { z } from 'zod';
import { sql } from 'kysely';
import { defineAction } from '@bizcity/platform/core/actions';
import type { Tx } from '../ban-hang/nap.js';
import { branchOf, CN } from './actions.js';
import { fundBranch, today } from './nap.js';

export const quyBatTatAction = defineAction({
  id: 'kiot.quy.bat-tat', title: 'Tắt hoặc bật sổ quỹ két của chi nhánh', permission: 'kiot:cau-hinh-sua', effect: 'write', idempotency: 'required', sideEffects: ['settings'],
  input: z.object({ chi_nhanh: CN, on: z.boolean() }), output: z.object({ chi_nhanh: z.string(), on: z.boolean() }),
  expose: { http: { method: 'PUT', path: '/api/v1/kiot/quy/bat-tat' }, mcp: false, ai: 'deny' }, branchOf,
  async handler(ctx, i) {
    const tx = ctx.data.tx as unknown as Tx, t = ctx.tenant.id, cn = await fundBranch(tx, t, i.chi_nhanh);
    await sql`INSERT INTO kiot_quy_so (tenant_id, chi_nhanh, open_date, bat, updated_by) VALUES (${t}::bigint, ${cn}, ${today()}::date, ${i.on}, ${ctx.actor.id})
      ON CONFLICT (tenant_id, chi_nhanh) DO UPDATE SET bat = excluded.bat, updated_by = excluded.updated_by, updated_at = now()`.execute(tx);
    return { chi_nhanh: cn, on: i.on };
  },
});
