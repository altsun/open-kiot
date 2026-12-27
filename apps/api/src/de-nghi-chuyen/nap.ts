// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 12:56 PM Johnny Chu - Chu Hoàng Anh] L4-DE-NGHI — nạp và ghi đề nghị điều chuyển; nơi nhận được chọn. Người gọi giữ giao dịch.
import { sql } from 'kysely';
import { Errors } from '@bizcity/platform/core/errors';
import { REQUEST_STATUS_LABEL, type RequestStatus } from '@open-kiot/retail-kernel';
import type { Tx } from '../ban-hang/nap.js';
import { qty, sumQty, type Dau } from '../chuyen-kho/nap.js';
import { khoBan } from '../dinh-muc/nap.js';
import { boLoTrong, type LoDong } from '../ton-kho/lo-dong.js';

export const LY_DO = [{ code: 'XCKho', label: 'Xuất chuyển kho' }] as const;
export interface DongDN extends LoDong { line_key: string; item_id: string; sku: string; name: string; unit: string; qty_base: string; stock_at: string; note: string }
export interface DeNghi {
  id: string; request_ref: string; request_no: string; version: number; doc_date: string; from_branch: string; from_kho: string; to_branch: string | null; to_kho: string; status: RequestStatus; partner_code: string; partner_name: string;
  reason_code: string; note: string; close_reason: string; created_by: string; created_by_name: string; decided_by: string | null; transfer_ref: string | null; transfer_no: string | null; transfer_status: string | null; lines: DongDN[];
}
export const gui = (p: DeNghi): Dau => ({ branch: p.from_branch, kho: p.from_kho });
export const nhan = (p: DeNghi): Dau => ({ branch: p.to_branch, kho: p.to_kho });
export const lam = (scope: readonly string[] | null, cn: string | null) => scope === null || (cn !== null && (cn === '' || scope.includes(cn)));

/** Nơi nhận: kho tổng trước (cấp trên), rồi kho bán của các chi nhánh khác. Kiot không có cây tổ chức nên mọi chi nhánh khác đều là anh em. */
export async function noiNhan(tx: Tx, t: string, from: string): Promise<{ chi_nhanh: string | null; kho: string; is_parent: boolean }[]> {
  const { rows } = await sql<{ kho: string }>`SELECT DISTINCT b.kho FROM kiot_stock_balance b WHERE b.tenant_id = ${t}::bigint AND NOT EXISTS (SELECT 1 FROM kiot_quay q WHERE q.tenant_id = b.tenant_id AND q.kho = b.kho) ORDER BY 1`.execute(tx);
  return [...rows.map((r) => ({ chi_nhanh: null, kho: r.kho, is_parent: true })), ...[...await khoBan(tx, t)].filter(([cn]) => cn !== from).map(([cn, kho]) => ({ chi_nhanh: cn, kho, is_parent: false }))];
}

export async function loadDeNghi(tx: Tx, t: string, ref: string, lock = false): Promise<DeNghi> {
  const h = (await sql<Omit<DeNghi, 'lines'>>`SELECT d.id::text, d.request_ref, d.request_no, d.version, to_char(d.doc_date, 'YYYY-MM-DD') AS doc_date, d.from_branch, d.from_kho, d.to_branch, d.to_kho, d.status, d.partner_code, d.partner_name,
      d.reason_code, d.note, d.close_reason, d.created_by, d.created_by_name, d.decided_by, d.transfer_ref, c.transfer_no, c.status AS transfer_status
    FROM kiot_de_nghi_chuyen d LEFT JOIN kiot_chuyen_kho c ON c.tenant_id = d.tenant_id AND c.transfer_ref = d.transfer_ref
    WHERE d.tenant_id = ${t}::bigint AND d.request_ref = ${ref} ${lock ? sql`FOR UPDATE OF d` : sql``}`.execute(tx)).rows[0];
  if (!h) throw Errors.notFound(`đề nghị điều chuyển ${ref}`);
  const l = await sql<DongDN>`SELECT line_key, item_id, sku, name, unit, qty_base::text, stock_at::text, note, lot_no, to_char(exp_date, 'YYYY-MM-DD') AS exp_date FROM kiot_de_nghi_chuyen_dong WHERE tenant_id = ${t}::bigint AND request_id = ${h.id}::bigint ORDER BY pos`.execute(tx);
  return { ...h, lines: l.rows.map((x) => ({ ...boLoTrong(x), qty_base: qty(x.qty_base), stock_at: qty(x.stock_at) })) };
}
/** Tồn lúc lập chỉ trả cho người làm việc ở chi nhánh gửi. Mở xem được từ một trong hai phía. */
export function xemDeNghi(p: DeNghi, scope: readonly string[] | null) {
  if (!lam(scope, p.from_branch) && !lam(scope, p.to_branch)) throw Errors.forbidden('Đề nghị của chi nhánh khác (BRANCH_OUT_OF_SCOPE)');
  const { id: _i, lines, transfer_ref, transfer_no, transfer_status, ...h } = p, thay = lam(scope, p.from_branch);
  return { ...h, status_label: REQUEST_STATUS_LABEL[p.status], reason_label: LY_DO.find((r) => r.code === p.reason_code)?.label ?? p.reason_code, total_qty: sumQty(lines.map((l) => l.qty_base)),
    transfer: transfer_ref ? { transfer_ref, transfer_no: transfer_no!, status: transfer_status! } : null, lines: lines.map(({ stock_at, ...l }) => ({ ...l, stock_at: thay ? stock_at : null })) };
}

export interface DauDN { to: Dau; partner_code: string; partner_name: string; reason_code: string; note: string }
async function ghiDong(tx: Tx, t: string, id: string, lines: readonly DongDN[]) {
  for (const [pos, l] of lines.entries()) await sql`INSERT INTO kiot_de_nghi_chuyen_dong (tenant_id, request_id, line_key, pos, item_id, sku, name, unit, qty_base, stock_at, note, lot_no, exp_date)
    VALUES (${t}::bigint, ${id}::bigint, ${l.line_key}, ${pos}, ${l.item_id}, ${l.sku}, ${l.name}, ${l.unit}, ${l.qty_base}::numeric, ${l.stock_at}::numeric, ${l.note}, ${l.lot_no ?? ''}, ${l.exp_date ?? null}::date)`.execute(tx);
}
export async function chenDeNghi(tx: Tx, t: string, by: { id: string; name: string }, h: DauDN & { ref: string; no: string; date: string; from: Dau }, lines: readonly DongDN[]) {
  const { rows } = await sql<{ id: string }>`INSERT INTO kiot_de_nghi_chuyen (tenant_id, request_ref, request_no, doc_date, from_branch, from_kho, to_branch, to_kho, status, partner_code, partner_name, reason_code, note, created_by, created_by_name)
    VALUES (${t}::bigint, ${h.ref}, ${h.no}, ${h.date}::date, ${h.from.branch}, ${h.from.kho}, ${h.to.branch}, ${h.to.kho}, 'pending', ${h.partner_code}, ${h.partner_name}, ${h.reason_code}, ${h.note}, ${by.id}, ${by.name}) RETURNING id::text`.execute(tx);
  await ghiDong(tx, t, rows[0]!.id, lines);
}
export async function suaDeNghi(tx: Tx, t: string, p: DeNghi, h: DauDN, lines: readonly DongDN[]) {
  await sql`UPDATE kiot_de_nghi_chuyen SET to_branch = ${h.to.branch}, to_kho = ${h.to.kho}, partner_code = ${h.partner_code}, partner_name = ${h.partner_name}, reason_code = ${h.reason_code}, note = ${h.note},
    version = version + 1, updated_at = now() WHERE tenant_id = ${t}::bigint AND id = ${p.id}::bigint`.execute(tx);
  await sql`DELETE FROM kiot_de_nghi_chuyen_dong WHERE tenant_id = ${t}::bigint AND request_id = ${p.id}::bigint`.execute(tx);
  await ghiDong(tx, t, p.id, lines);
}
export async function quyetDinh(tx: Tx, t: string, p: DeNghi, actor: string, status: RequestStatus, o: { reason?: string; transferRef?: string } = {}) {
  await sql`UPDATE kiot_de_nghi_chuyen SET status = ${status}, close_reason = ${o.reason ?? ''}, transfer_ref = ${o.transferRef ?? null}, decided_by = ${actor}, decided_at = now(), version = version + 1, updated_at = now()
    WHERE tenant_id = ${t}::bigint AND id = ${p.id}::bigint`.execute(tx);
}
