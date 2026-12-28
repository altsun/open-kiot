// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-28 06:00 PM Johnny Chu - Chu Hoàng Anh] L3-CA-CHUYEN-TIEN — phiếu chuyển tiền rút két của quầy nào và ca nào trừ (NT-BH-123; open-ketoan@e387cf7f4:modules/pos/api/domain/shifts.ts:44-90).
//   Khác bản gốc: Kế toán một chi nhánh một két nên tính theo giờ lập; Kiot một quầy một két nên phiếu ghi sẵn quầy và ca lúc lập, một phiếu không bao giờ trừ ở hai két.
import { sql } from 'kysely';
import { Errors } from '@bizcity/platform/core/errors';
import type { Tx } from '../ban-hang/nap.js';
import { money } from './nap.js';

export interface Till { code: string; name: string; branch: string; open: boolean }
/** Các quầy đang dùng, để chọn két khi lập phiếu. */
export const listTills = async (tx: Tx, t: string): Promise<Till[]> => (await sql<Till>`SELECT q.code, q.name, q.chi_nhanh AS branch, EXISTS (SELECT 1 FROM kiot_ca c
    WHERE c.tenant_id = q.tenant_id AND c.quay_id = q.id AND c.status = 'open') AS open FROM kiot_quay q WHERE q.tenant_id = ${t}::bigint AND q.archived_at IS NULL ORDER BY q.code`.execute(tx)).rows;

export interface TillShift { quay_id: string | null; ca_id: string | null }
/**
 * Két của phiếu. Người lập chỉ rõ quầy thì theo đó; không thì quầy duy nhất đang mở ca, hoặc quầy duy nhất của chi nhánh.
 * Rút tiền mặt mà nhiều quầy đang mở ca ⇒ 400 TILL_REQUIRED, không đoán. Ca mở sau lúc lập phiếu (`at`) thì không tính phiếu này.
 */
export async function tillOf(tx: Tx, t: string, i: { branch: string; quay: string; cash: boolean; at: Date | null }): Promise<TillShift> {
  const { rows } = await sql<{ id: string; code: string; ca: string | null }>`SELECT q.id::text, q.code, c.id::text AS ca FROM kiot_quay q
    LEFT JOIN kiot_ca c ON c.tenant_id = q.tenant_id AND c.quay_id = q.id AND c.status = 'open' AND c.opened_at <= coalesce(${i.at}::timestamptz, now())
    WHERE q.tenant_id = ${t}::bigint AND q.chi_nhanh = ${i.branch} AND q.archived_at IS NULL ORDER BY q.code`.execute(tx);
  if (i.quay) {
    const r = rows.find((x) => x.code === i.quay);
    if (!r) throw Errors.validation(`Quầy ${i.quay} không thuộc chi nhánh gửi.`, { code: 'TILL_NOT_IN_BRANCH', quay: i.quay, branch: i.branch });
    return { quay_id: r.id, ca_id: r.ca };
  }
  const open = rows.filter((x) => x.ca);
  if (open.length > 1) {
    if (!i.cash) return { quay_id: null, ca_id: null };
    throw Errors.validation('Chi nhánh có nhiều quầy đang mở ca: chọn quầy có két bị rút tiền.', { code: 'TILL_REQUIRED', quays: open.map((x) => x.code) });
  }
  const r = open[0] ?? (rows.length === 1 ? rows[0] : undefined);
  return { quay_id: r?.id ?? null, ca_id: r?.ca ?? null };
}

/** Giữ các ca này tới hết giao dịch (chốt ca khoá cùng dòng), trả về ca còn mở. */
export async function lockShifts(tx: Tx, t: string, ids: readonly (string | null)[]): Promise<Set<string>> {
  const want = ids.filter((x): x is string => x !== null);
  if (!want.length) return new Set();
  const { rows } = await sql<{ id: string; status: string }>`SELECT id::text, status FROM kiot_ca WHERE tenant_id = ${t}::bigint AND id = ANY(${want}::bigint[]) ORDER BY id FOR UPDATE`.execute(tx);
  return new Set(rows.filter((r) => r.status === 'open').map((r) => r.id));
}

export interface ShiftTransfer { transfer_ref: string; transfer_no: string; amount: string }
/** Phiếu mang tiền mặt ra khỏi két của ca, theo bản hiện hành của phiếu. Sửa thành rút ngân hàng hoặc chuyển sang chi nhánh khác thì thôi trừ. */
export const shiftTransfers = async (tx: Tx, t: string, caId: string): Promise<ShiftTransfer[]> => (await sql<ShiftTransfer>`SELECT m.transfer_ref, m.transfer_no, m.amount::text
    FROM kiot_quy_chuyen m JOIN kiot_quay q ON q.id = m.quay_id AND q.tenant_id = m.tenant_id AND q.chi_nhanh = m.from_code
   WHERE m.tenant_id = ${t}::bigint AND m.ca_id = ${caId}::bigint AND m.from_bank = '' ORDER BY m.id`.execute(tx)).rows.map((r) => ({ ...r, amount: money(r.amount) }));

/**
 * Phiếu rút tiền mặt mà biên bản của ca đã chốt không trừ: phiếu cũ chưa ghi quầy (kể cả ca chốt trước khi có cột này), hoặc phiếu đổi sang tiền mặt sau khi chốt.
 * Biên bản không sửa lại, nên số lệch của ca đó không gửi tự động được.
 */
export const missedTransfers = async (tx: Tx, t: string, caId: string): Promise<string[]> => (await sql<{ no: string }>`SELECT m.transfer_no AS no FROM kiot_ca c
    JOIN kiot_quay q ON q.id = c.quay_id AND q.tenant_id = c.tenant_id JOIN kiot_quy_chuyen m ON m.tenant_id = c.tenant_id AND m.from_code = q.chi_nhanh AND m.from_bank = ''
   WHERE c.tenant_id = ${t}::bigint AND c.id = ${caId}::bigint
     AND (m.ca_id = c.id OR (m.ca_id IS NULL AND (m.quay_id IS NULL OR m.quay_id = c.quay_id) AND m.created_at BETWEEN c.opened_at AND c.closed_at))
     AND NOT coalesce(c.report -> 'cash_transfers', '[]') @> jsonb_build_array(jsonb_build_object('transfer_ref', m.transfer_ref))
   ORDER BY m.id`.execute(tx)).rows.map((r) => r.no);
