// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 01:40 PM Johnny Chu - Chu Hoàng Anh] L2-NB — nguồn bán của đơn và sửa ghi chú sau khi bán: đọc / ghi CSDL. Cửa hàng chưa khai nguồn nào thì dùng danh sách sẵn có; lần sửa đầu tiên mới ghi danh sách đó xuống bảng.
import { sql } from 'kysely';
import { Errors } from '@bizcity/platform/core/errors';
import { matchSaleSource, SEED_SALE_SOURCES, type SaleSource } from '@open-kiot/retail-kernel';
import type { Tx } from './nap.js';

export async function saleSources(tx: Tx, tenantId: string): Promise<readonly SaleSource[]> {
  const { rows } = await sql<SaleSource>`SELECT code, name, kind, sort_order AS "sortOrder", active FROM kiot_nguon_ban WHERE tenant_id = ${tenantId}::bigint ORDER BY sort_order, code`.execute(tx);
  return rows.length ? rows : SEED_SALE_SOURCES;
}

/** Nguồn của đơn đang chốt; nguồn lạ hoặc đã ngừng ⇒ từ chối, thu ngân chọn lại. */
export async function sourceOfSale(tx: Tx, tenantId: string, input: string | undefined): Promise<SaleSource> {
  const m = matchSaleSource(await saleSources(tx, tenantId), input);
  if (!m.ok) throw Errors.validation(m.message, { code: 'SALE_SOURCE', field: 'source', reason: m.reason, source: input ?? '' });
  return m.source;
}

/** Nguồn đã có đơn dùng: chỉ ngừng dùng được. */
export async function usedSources(tx: Tx, tenantId: string): Promise<Set<string>> {
  return new Set((await sql<{ c: string }>`SELECT DISTINCT source_code AS c FROM kiot_sale WHERE tenant_id = ${tenantId}::bigint`.execute(tx)).rows.map((r) => r.c));
}

export interface SourceInput { code: string; name: string; kind: 'online' | 'offline'; sort_order?: number; active?: boolean }
/** Thêm (create) hoặc sửa một nguồn. Mã không đổi được vì đơn cũ giữ mã. */
export async function saveSource(tx: Tx, tenantId: string, actor: string, i: SourceInput, create: boolean): Promise<void> {
  await sql`SELECT pg_advisory_xact_lock(hashtextextended(${`kiot.nguon-ban:${tenantId}`}, 0))`.execute(tx); // hai người cùng thêm / sửa thì xếp hàng
  const list = await saleSources(tx, tenantId), cur = list.find((s) => s.code === i.code), name = i.name.trim();
  if (list === SEED_SALE_SOURCES) {
    for (const s of SEED_SALE_SOURCES) await sql`INSERT INTO kiot_nguon_ban (tenant_id, code, name, kind, sort_order, created_by, updated_by) VALUES (${tenantId}::bigint, ${s.code}, ${s.name}, ${s.kind}, ${s.sortOrder}, 'system', 'system')`.execute(tx);
  }
  if (create && cur) throw Errors.conflict(`Mã nguồn bán ${i.code} đã có${cur.active ? '' : ': nguồn đang ngừng, bật lại để dùng'}`, { code: 'SALE_SOURCE_EXISTS', field: 'code' });
  if (!create && !cur) throw Errors.notFound(`nguồn bán ${i.code}`);
  if (list.some((s) => s.code !== i.code && s.name.trim().toLowerCase() === name.toLowerCase())) throw Errors.conflict(`Tên nguồn bán "${name}" đã có`, { code: 'SALE_SOURCE_EXISTS', field: 'name' });
  const sort = i.sort_order ?? cur?.sortOrder ?? Math.max(0, ...list.map((s) => s.sortOrder)) + 10;
  await sql`INSERT INTO kiot_nguon_ban (tenant_id, code, name, kind, sort_order, active, created_by, updated_by)
    VALUES (${tenantId}::bigint, ${i.code}, ${name}, ${i.kind}, ${sort}, ${i.active ?? cur?.active ?? true}, ${actor}, ${actor})
    ON CONFLICT (tenant_id, code) DO UPDATE SET name = EXCLUDED.name, kind = EXCLUDED.kind, sort_order = EXCLUDED.sort_order, active = EXCLUDED.active, updated_by = EXCLUDED.updated_by, updated_at = now()`.execute(tx);
}

/** Đổi ghi chú của đơn đã lập; chữ không đổi thì không ghi gì. Trả ghi chú cuối và có đổi hay không. */
export async function setSaleNote(tx: Tx, tenantId: string, docRef: string, note: string, by: { id: string; name: string }): Promise<boolean> {
  const s = (await sql<{ id: string; note: string }>`SELECT id::text, note FROM kiot_sale WHERE tenant_id = ${tenantId}::bigint AND doc_ref = ${docRef} FOR UPDATE`.execute(tx)).rows[0];
  if (!s) throw Errors.notFound(`đơn bán ${docRef}`);
  if (s.note === note) return false;
  await sql`UPDATE kiot_sale SET note = ${note} WHERE tenant_id = ${tenantId}::bigint AND id = ${s.id}::bigint`.execute(tx);
  await sql`INSERT INTO kiot_sale_ghi_chu (tenant_id, sale_id, note_before, note_after, created_by, created_by_name)
    VALUES (${tenantId}::bigint, ${s.id}::bigint, ${s.note}, ${note}, ${by.id}, ${by.name.slice(0, 200)})`.execute(tx);
  return true;
}
