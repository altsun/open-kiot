// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 12:41 PM Johnny Chu - Chu Hoàng Anh] L4-DINH-MUC — ghi phiếu đăng ký định mức và ghi định mức khi duyệt. Người gọi giữ giao dịch và khoá phiếu.
import { sql } from 'kysely';
import { Errors } from '@bizcity/platform/core/errors';
import type { MaxStatus } from '@open-kiot/retail-kernel';
import type { Tx } from '../ban-hang/nap.js';
import type { DongPhieu, Loai, PhieuDM } from './nap.js';

export interface Viec { tx: Tx; t: string; actor: string }
export type DongGhi = Omit<DongPhieu, 'cells'> & { cells: { chi_nhanh: string; kho: string; max: string }[] };

async function ghiDong(v: Viec, id: string, lines: readonly DongGhi[]) {
  for (const [pos, l] of lines.entries()) {
    await sql`INSERT INTO kiot_dinh_muc_dong (tenant_id, phieu_id, line_key, pos, item_id, sku, name, unit, pack, ncc_sku, note, current_max, avg_per_day, suggested_max)
      VALUES (${v.t}::bigint, ${id}::bigint, ${l.line_key}, ${pos}, ${l.item_id}, ${l.sku}, ${l.name}, ${l.unit}, ${l.pack}::numeric, ${l.ncc_sku}, ${l.note}, ${l.current_max}::numeric, ${l.avg_per_day}::numeric, ${l.suggested_max}::numeric)`.execute(v.tx);
    for (const o of l.cells) await sql`INSERT INTO kiot_dinh_muc_o (tenant_id, phieu_id, line_key, chi_nhanh, kho, proposed_max) VALUES (${v.t}::bigint, ${id}::bigint, ${l.line_key}, ${o.chi_nhanh}, ${o.kho}, ${o.max}::numeric)`.execute(v.tx);
  }
}
export async function chen(v: Viec, h: { ref: string; no: string; kind: Loai; cn: string; status: MaxStatus; title: string; note: string }, lines: readonly DongGhi[]) {
  const { rows } = await sql<{ id: string }>`INSERT INTO kiot_dinh_muc_phieu (tenant_id, doc_ref, doc_no, kind, chi_nhanh, status, title, note, created_by)
    VALUES (${v.t}::bigint, ${h.ref}, ${h.no}, ${h.kind}, ${h.cn}, ${h.status}, ${h.title}, ${h.note}, ${v.actor}) RETURNING id::text`.execute(v.tx);
  await ghiDong(v, rows[0]!.id, lines);
}
export async function sua(v: Viec, p: PhieuDM, h: { status: MaxStatus; title: string; note: string }, lines: readonly DongGhi[]) {
  await sql`UPDATE kiot_dinh_muc_phieu SET version = version + 1, status = ${h.status}, title = ${h.title}, note = ${h.note}, updated_at = now() WHERE tenant_id = ${v.t}::bigint AND id = ${p.id}::bigint`.execute(v.tx);
  await sql`DELETE FROM kiot_dinh_muc_dong WHERE tenant_id = ${v.t}::bigint AND phieu_id = ${p.id}::bigint`.execute(v.tx);
  await ghiDong(v, p.id, lines);
}
export async function dong(v: Viec, p: PhieuDM, reason: string) {
  await sql`UPDATE kiot_dinh_muc_phieu SET version = version + 1, status = 'cancelled', review_note = ${reason}, updated_at = now() WHERE tenant_id = ${v.t}::bigint AND id = ${p.id}::bigint`.execute(v.tx);
}
/** Số người duyệt chốt; ô không gửi giữ số đề nghị. */
export async function chot(v: Viec, p: PhieuDM, review: string, cells: readonly { line_key: string; chi_nhanh: string; max: string }[]) {
  for (const c of cells) {
    const r = await sql`UPDATE kiot_dinh_muc_o SET final_max = ${c.max}::numeric WHERE tenant_id = ${v.t}::bigint AND phieu_id = ${p.id}::bigint AND line_key = ${c.line_key} AND chi_nhanh = ${c.chi_nhanh}`.execute(v.tx);
    if (!r.numAffectedRows) throw Errors.validation(`Phiếu không có ô ${c.line_key} của chi nhánh ${c.chi_nhanh}`, { code: 'CELL_UNKNOWN' });
  }
  await sql`UPDATE kiot_dinh_muc_phieu SET version = version + 1, status = 'approved', review_note = ${review}, approved_by = ${v.actor}, approved_at = now(), updated_at = now() WHERE tenant_id = ${v.t}::bigint AND id = ${p.id}::bigint`.execute(v.tx);
}
export async function ganMa(v: Viec, p: PhieuDM, lineKey: string, h: { itemId: string; sku: string; unit: string }) {
  await sql`UPDATE kiot_dinh_muc_dong SET item_id = ${h.itemId}, sku = ${h.sku}, unit = ${h.unit} WHERE tenant_id = ${v.t}::bigint AND phieu_id = ${p.id}::bigint AND line_key = ${lineKey}`.execute(v.tx);
  await sql`UPDATE kiot_dinh_muc_phieu SET version = version + 1, updated_at = now() WHERE tenant_id = ${v.t}::bigint AND id = ${p.id}::bigint`.execute(v.tx);
}

export interface Muc { kho: string; chi_nhanh: string; item_id: string; sku: string; before: string | null; max: string }
/** Ghi vào định mức mọi ô chưa ghi của dòng đã có mã. Dòng hàng mới chưa có mã thì chờ gắn mã. Thứ tự khoá cố định theo kho, mã. */
export async function apDung(v: Viec, p: PhieuDM): Promise<Muc[]> {
  const viec = p.lines.flatMap((l) => (l.item_id ? l.cells.filter((o) => !o.applied).map((o) => ({ l, o })) : []))
    .sort((a, b) => (`${a.o.kho}|${a.l.item_id}` < `${b.o.kho}|${b.l.item_id}` ? -1 : 1));
  const ra: Muc[] = [];
  for (const { l, o } of viec) {
    const max = o.final_max ?? o.proposed_max;
    const { rows } = await sql<{ before: string | null }>`WITH cu AS (SELECT trim_scale(max_qty)::text AS m FROM kiot_dinh_muc WHERE tenant_id = ${v.t}::bigint AND kho = ${o.kho} AND item_id = ${l.item_id}),
      ghi AS (INSERT INTO kiot_dinh_muc (tenant_id, kho, item_id, max_qty, doc_ref, updated_by) VALUES (${v.t}::bigint, ${o.kho}, ${l.item_id}, ${max}::numeric, ${p.doc_ref}, ${v.actor})
        ON CONFLICT (tenant_id, kho, item_id) DO UPDATE SET max_qty = EXCLUDED.max_qty, doc_ref = EXCLUDED.doc_ref, updated_by = EXCLUDED.updated_by, updated_at = now() RETURNING 1)
      SELECT (SELECT m FROM cu) AS before FROM ghi`.execute(v.tx);
    await sql`UPDATE kiot_dinh_muc_o SET applied_at = now() WHERE tenant_id = ${v.t}::bigint AND phieu_id = ${p.id}::bigint AND line_key = ${l.line_key} AND chi_nhanh = ${o.chi_nhanh}`.execute(v.tx);
    ra.push({ kho: o.kho, chi_nhanh: o.chi_nhanh, item_id: l.item_id!, sku: l.sku, before: rows[0]!.before, max });
  }
  return ra;
}
