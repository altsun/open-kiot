// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-28 01:43 AM Johnny Chu - Chu Hoàng Anh] L4-KHO-QUA — kho quà khai ở màn cài đặt: chi nhánh phải có quầy, kho không phải kho bán hay kho hàng trả lại.
import { sql } from 'kysely';
import { registerValidator } from '@bizcity/platform/entity/entity';
import type { Tx } from '../ban-hang/nap.js';
import { khoQuaSai } from './kho.js';

let done = false;
export function registerGiftKhoValidator(): void {
  if (done) return;
  done = true;
  registerValidator('kiot.kho-qua', {
    app: 'kiot', id: 'kiot.kho-qua.kho', on: ['create', 'update', 'import'],
    async check(v, ctx) {
      const tx = ctx.tx as Tx, t = ctx.tenantId;
      if (typeof v.chi_nhanh === 'string' && !(await sql`SELECT 1 FROM kiot_quay WHERE tenant_id = ${t}::bigint AND chi_nhanh = ${v.chi_nhanh} LIMIT 1`.execute(tx)).rows[0]) return { field: 'chi_nhanh', message: `Chưa có quầy nào ở chi nhánh ${v.chi_nhanh}` };
      if (typeof v.kho !== 'string') return;
      const loi = await khoQuaSai(tx, t, v.kho);
      if (loi) return { field: 'kho', message: `Không dùng làm kho quà được: ${loi}` };
    },
  });
}
