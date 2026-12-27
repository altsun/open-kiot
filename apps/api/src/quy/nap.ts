// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 11:07 AM Johnny Chu - Chu Hoàng Anh] L4-QUY — nạp dữ liệu sổ quỹ két của một chi nhánh: cấu hình sổ, khoản ghi tay, tiền mặt bán / hoàn theo ngày.
//   Bán tiền mặt = tiền TM thực thu của đơn (đã trừ thối) ở các quầy thuộc chi nhánh, trừ đơn huỷ; hoàn = phiếu trả hoàn TM ở quầy thuộc chi nhánh.
import { sql } from 'kysely';
import type { ManualEntry } from '@open-kiot/retail-kernel';
import type { Tx } from '../ban-hang/nap.js';

export const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date());
const int = (s: string) => s.replace(/\.0+$/, '');

export interface SoQuy { open_date: string | null; alert_amount: string; alert_days: number }
export async function loadSo(tx: Tx, t: string, cn: string): Promise<SoQuy> {
  const r = await sql<SoQuy>`SELECT to_char(open_date, 'YYYY-MM-DD') AS open_date, alert_amount::text, alert_days
    FROM kiot_quy_so WHERE tenant_id = ${t}::bigint AND chi_nhanh = ${cn}`.execute(tx);
  const s = r.rows[0];
  return s ? { ...s, alert_amount: int(s.alert_amount) } : { open_date: null, alert_amount: '20000000', alert_days: 3 };
}

export interface Khoan { entry_ref: string; entry_type: string; direction: string; amount: string; entry_date: string; note: string; created_by: string }
/** Khoản ghi tay còn hiệu lực có ngày ≤ to (mọi khoản trước kỳ cần cho tồn đầu). */
export async function loadKhoan(tx: Tx, t: string, cn: string, to: string): Promise<Khoan[]> {
  const r = await sql<Khoan>`SELECT entry_ref, entry_type, direction, amount::text, to_char(entry_date, 'YYYY-MM-DD') AS entry_date, note, created_by
    FROM kiot_quy_khoan WHERE tenant_id = ${t}::bigint AND chi_nhanh = ${cn} AND deleted_at IS NULL AND entry_date <= ${to}::date
    ORDER BY entry_date, id`.execute(tx);
  return r.rows.map((k) => ({ ...k, amount: int(k.amount) }));
}
export const asManual = (ks: readonly Khoan[]): ManualEntry[] => ks.map((k) => ({ date: k.entry_date, type: k.entry_type as ManualEntry['type'], amount: k.amount }));

/** Tiền mặt bán và hoàn theo ngày trong [from, to] của các quầy thuộc chi nhánh. */
export async function cashDaily(tx: Tx, t: string, cn: string, from: string, to: string): Promise<{ sales: Record<string, string>; refunds: Record<string, string> }> {
  const sales = await sql<{ d: string; a: string }>`
    SELECT to_char(s.business_date, 'YYYY-MM-DD') AS d, sum(p.amount)::text AS a
      FROM kiot_sale s JOIN kiot_quay q ON q.id = s.quay_id AND q.tenant_id = s.tenant_id
      JOIN kiot_sale_payment p ON p.sale_id = s.id AND p.tenant_id = s.tenant_id
     WHERE s.tenant_id = ${t}::bigint AND q.chi_nhanh = ${cn} AND s.sale_status <> 'voided' AND p.method_code = 'TM'
       AND s.business_date BETWEEN ${from}::date AND ${to}::date GROUP BY 1`.execute(tx);
  const refunds = await sql<{ d: string; a: string }>`
    SELECT to_char(r.business_date, 'YYYY-MM-DD') AS d, sum(r.total)::text AS a
      FROM kiot_return r JOIN kiot_quay q ON q.id = r.quay_id AND q.tenant_id = r.tenant_id
     WHERE r.tenant_id = ${t}::bigint AND q.chi_nhanh = ${cn} AND r.refund_method = 'TM'
       AND r.business_date BETWEEN ${from}::date AND ${to}::date GROUP BY 1`.execute(tx);
  const map = (rows: { d: string; a: string }[]) => Object.fromEntries(rows.map((x) => [x.d, int(x.a)]));
  return { sales: map(sales.rows), refunds: map(refunds.rows) };
}
