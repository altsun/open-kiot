// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-28 10:37 PM Johnny Chu - Chu Hoàng Anh] P-OFF-MAY-CHU — chương trình khuyến mại đưa về máy bán: chương trình nào áp được lúc mất mạng, chương trình nào cần máy chủ và vì sao.
import { sql } from 'kysely';
import type { CustomerField, PromoProgram, Remaining } from '@open-kiot/retail-kernel';
import type { Tx } from '../ban-hang/nap.js';
import { itemsOf, lotItems } from '../khuyen-mai/luat.js';
import { PROGRAM_COLS, programHash, remainingAt, toKernel, type ProgramRow } from '../khuyen-mai/nap.js';

/** Vì sao chương trình không áp được lúc mất mạng; trống = áp được. */
export function onlineOnly(r: Pick<ProgramRow, 'kind' | 'auto_apply' | 'options' | 'rules'>): string {
  const o = r.options, lots = lotItems(r.rules);
  if (r.kind === 'voucher' || !r.auto_apply) return 'Mã giảm giá cần kiểm lượt dùng trên máy chủ';
  if (r.kind === 'member_tier' || o.member_tiers?.length) return 'Ưu đãi theo hạng thành viên cần tra khách trên máy chủ';
  if (o.birthday) return 'Ưu đãi sinh nhật cần tra khách trên máy chủ';
  if (o.require_customer?.some((f) => f !== 'phone' && f !== 'name')) return 'Chương trình cần hồ sơ khách trên máy chủ'; // SĐT và tên thì thu ngân gõ tại máy
  if (lots.all || lots.items.length) return 'Chương trình theo lô, hạn dùng cần tra lô trên máy chủ';
  if (o.limits?.uses) return 'Chương trình có hạn mức lượt cần đếm trên máy chủ';
  return '';
}

export interface OfflineProgram { program: PromoProgram; version: number; hash: string; remaining: Remaining | null; /** Thông tin khách phải có mới áp được. */ require_customer: readonly CustomerField[]; offline: boolean; offline_reason: string }
/** Chương trình của chi nhánh còn chạy hoặc sắp chạy. */
export async function programsFor(tx: Tx, t: string, branch: string, at: Date): Promise<OfflineProgram[]> {
  const { rows } = await sql<ProgramRow>`SELECT ${PROGRAM_COLS} FROM kiot_khuyen_mai WHERE tenant_id = ${t}::bigint AND active AND archived_at IS NULL
    AND (end_at IS NULL OR end_at >= ${at}) AND (chi_nhanh = '{}' OR ${branch} = ANY(chi_nhanh)) ORDER BY id`.execute(tx);
  const ids = [...new Set(rows.flatMap((r) => [...itemsOf(r.rules).all, ...(r.options.scope_items ?? [])]))];
  const sku = new Map((await sql<{ id: string; code: string }>`SELECT id, code FROM cc_items WHERE tenant_id = ${t}::bigint AND id = ANY(${ids}::text[])`.execute(tx)).rows.map((r) => [r.id, r.code]));
  const left = await remainingAt(tx, t, branch, rows);
  return rows.map((r) => { const reason = onlineOnly(r); return { program: toKernel(r, (id) => sku.get(id) ?? id), version: r.version, hash: programHash(r), remaining: left.get(r.id) ?? null, require_customer: r.options.require_customer ?? [], offline: reason === '', offline_reason: reason }; });
}
