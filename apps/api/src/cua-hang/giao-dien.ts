// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 07:47 PM Johnny Chu - Chu Hoàng Anh] P5-GD — lưu giao diện máy bán của một chi nhánh. Ai bán hàng ở chi nhánh cũng chọn được, như OpenPOS (open-pos@104b3075:includes/class-tgs-pos-shop-theme.php:646-676). Khoá giao diện giữ nguyên của hệ cũ; hai bản tự bật theo khổ màn không nằm trong danh sách.
import { z } from 'zod';
import { sql } from 'kysely';
import { defineAction } from '@bizcity/platform/core/actions';
import { Errors } from '@bizcity/platform/core/errors';
import type { Tx } from '../ban-hang/nap.js';

export const THEMES = ['mac_dinh', 'trung_thu', 'quoc_khanh', 'meo_than_tai', 'xanh_la', 'van_hoa_viet_nam', 'noel', 'tet_am_lich', 'co_dien'] as const;

export const themeSetAction = defineAction({
  id: 'kiot.shop-theme.set', title: 'Đổi giao diện máy bán', permission: 'kiot:ban-hang-lap', effect: 'write', idempotency: 'required', sideEffects: ['settings'],
  input: z.object({ branch: z.string().regex(/^[A-Z0-9_.-]{0,20}$/), theme: z.enum(THEMES) }), output: z.object({ branch: z.string(), theme: z.enum(THEMES) }),
  expose: { http: { method: 'PUT', path: '/api/v1/kiot/cai-dat/giao-dien' }, mcp: false, ai: 'deny' }, branchOf: async (_ctx, i) => i.branch || null,
  evidence: { objectType: 'kiot.shop-theme', objectId: (i) => i.branch || 'chung' },
  async handler(ctx, i) {
    const tx = ctx.data.tx as unknown as Tx, t = ctx.tenant.id, theme = i.theme === 'mac_dinh' ? '' : i.theme;
    const { rows } = await sql`SELECT 1 FROM kiot_quay WHERE tenant_id = ${t}::bigint AND chi_nhanh = ${i.branch} AND archived_at IS NULL LIMIT 1`.execute(tx);
    if (!rows.length) throw Errors.notFound(`chi nhánh ${i.branch || '(chung)'}`);
    await sql`INSERT INTO kiot_thong_tin_in (tenant_id, chi_nhanh, theme, updated_by) VALUES (${t}::bigint, ${i.branch}, ${theme}, ${ctx.actor.id})
      ON CONFLICT (tenant_id, chi_nhanh) DO UPDATE SET theme = excluded.theme, updated_by = excluded.updated_by, updated_at = now()`.execute(tx);
    return i;
  },
});
