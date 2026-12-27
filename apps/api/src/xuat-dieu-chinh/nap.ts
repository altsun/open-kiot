// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 02:18 PM Johnny Chu - Chu Hoàng Anh] L4-XUAT-DC — nạp và ghi phiếu xuất điều chỉnh. Người gọi giữ giao dịch.
import { sql } from 'kysely';
import { z } from 'zod';
import { Errors } from '@bizcity/platform/core/errors';
import type { Tx } from '../ban-hang/nap.js';
import { qty } from '../chuyen-kho/nap.js';

export const Ref = z.string().regex(/^kiot\.stock-issue:[0-9A-HJKMNP-TV-Z]{26}$/), Cn = z.string().regex(/^([A-Z0-9_.-]{1,20})?$/).optional();
export const TT = z.enum(['approved', 'cancelled']);
export const STATUS_LABEL = { approved: 'Đã duyệt', cancelled: 'Đã huỷ' } as const;
export interface DongX { line_key: string; item_id: string; sku: string; name: string; unit: string; unit_ratio: string; unit_qty: string; base_unit: string; qty_base: string; stock_at: string }
export interface PhieuX {
  id: string; issue_ref: string; issue_no: string; version: number; doc_date: string; chi_nhanh: string; kho: string; reason_code: string; reason_label: string; note: string; status: keyof typeof STATUS_LABEL;
  cancel_reason: string; created_by: string; created_by_name: string; created_at: Date; lines: DongX[];
}

export async function loadPhieuX(tx: Tx, t: string, ref: string, lock = false): Promise<PhieuX> {
  const h = (await sql<Omit<PhieuX, 'lines'>>`SELECT id::text, issue_ref, issue_no, version, to_char(doc_date, 'YYYY-MM-DD') AS doc_date, chi_nhanh, kho, reason_code, reason_label, note, status, cancel_reason, created_by, created_by_name, created_at
    FROM kiot_xuat_dc WHERE tenant_id = ${t}::bigint AND issue_ref = ${ref} ${lock ? sql`FOR UPDATE` : sql``}`.execute(tx)).rows[0];
  if (!h) throw Errors.notFound(`phiếu xuất điều chỉnh ${ref}`);
  const l = await sql<DongX>`SELECT line_key, item_id, sku, name, unit, trim_scale(unit_ratio)::text AS unit_ratio, unit_qty::text, base_unit, qty_base::text, stock_at::text FROM kiot_xuat_dc_dong
    WHERE tenant_id = ${t}::bigint AND issue_id = ${h.id}::bigint ORDER BY pos`.execute(tx);
  return { ...h, lines: l.rows.map((x) => ({ ...x, unit_qty: qty(x.unit_qty), qty_base: qty(x.qty_base), stock_at: qty(x.stock_at) })) };
}
export const viewPhieuX = ({ id: _i, created_at, ...p }: PhieuX) => ({ ...p, status_label: STATUS_LABEL[p.status], created_at: created_at.toISOString() });
export const phieuXOut = z.object({ issue_ref: z.string(), issue_no: z.string(), version: z.number(), doc_date: z.string(), chi_nhanh: z.string(), kho: z.string(), reason_code: z.string(), reason_label: z.string(), note: z.string(), status: TT, status_label: z.string(),
  cancel_reason: z.string(), created_by: z.string(), created_by_name: z.string(), created_at: z.string(), lines: z.array(z.object({ line_key: z.string(), item_id: z.string(), sku: z.string(), name: z.string(), unit: z.string(), unit_ratio: z.string(),
    unit_qty: z.string(), base_unit: z.string(), qty_base: z.string(), stock_at: z.string() })) });

export async function tonKho(tx: Tx, t: string, kho: string, ids: readonly string[]): Promise<Map<string, string>> {
  const { rows } = await sql<{ i: string; q: string }>`SELECT item_id AS i, qty_base::text AS q FROM kiot_stock_balance WHERE tenant_id = ${t}::bigint AND kho = ${kho} AND item_id = ANY(${[...ids]}::text[])`.execute(tx);
  return new Map(rows.map((r) => [r.i, qty(r.q)]));
}
export async function chenPhieuX(tx: Tx, t: string, by: { id: string; name: string }, h: { ref: string; no: string; date: string; cn: string; kho: string; reason: string; label: string; note: string }, lines: readonly DongX[]) {
  const { rows } = await sql<{ id: string }>`INSERT INTO kiot_xuat_dc (tenant_id, issue_ref, issue_no, doc_date, chi_nhanh, kho, reason_code, reason_label, note, created_by, created_by_name)
    VALUES (${t}::bigint, ${h.ref}, ${h.no}, ${h.date}::date, ${h.cn}, ${h.kho}, ${h.reason}, ${h.label}, ${h.note}, ${by.id}, ${by.name}) RETURNING id::text`.execute(tx);
  for (const [pos, l] of lines.entries()) await sql`INSERT INTO kiot_xuat_dc_dong (tenant_id, issue_id, line_key, pos, item_id, sku, name, unit, unit_ratio, unit_qty, base_unit, qty_base, stock_at)
    VALUES (${t}::bigint, ${rows[0]!.id}::bigint, ${l.line_key}, ${pos}, ${l.item_id}, ${l.sku}, ${l.name}, ${l.unit}, ${l.unit_ratio}::numeric, ${l.unit_qty}::numeric, ${l.base_unit}, ${l.qty_base}::numeric, ${l.stock_at}::numeric)`.execute(tx);
}
