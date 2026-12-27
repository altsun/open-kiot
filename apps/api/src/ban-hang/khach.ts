// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 12:51 PM Johnny Chu - Chu Hoàng Anh] L2-KH — khách tại quầy, theo open-ketoan modules/pos/api/customers.ts: tìm theo SĐT / tên không dấu / mã, số đơn và lần mua gần nhất đếm từ đơn đã hoàn tất.
//   Khách = danh mục đối tác của lõi (customer, both; chưa lưu trữ) + người đã mua kèm SĐT mà chưa có trong danh mục (đơn giữ tên, SĐT; mã = SĐT).
//   Nợ ở đây là tổng ghi nợ trên các đơn của Kiot; phần đã thu tại quầy ở cong-no.ts, số dư công nợ thuộc Kế toán.
import { sql } from 'kysely';
import { normalizePhone, WALK_IN } from '@open-kiot/retail-kernel';
import { collectedOf } from './cong-no.js';
import { money } from './doc.js';
import { profiles } from './ho-so-khach.js';
import type { Tx } from './nap.js';

export interface Customer { code: string; name: string; phone: string; address: string; tax_code: string; email: string; birthday: string | null; in_catalog: boolean; order_count: number; total_spent: string; credit_sold: string; last_order_at: string | null }
type Row = Omit<Customer, 'last_order_at'> & { last_order_at: Date | null };

/** Bỏ dấu tiếng Việt, chữ thường (customers.ts:19). */
export const fold = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();
// Bảng cho translate(): CSDL không cần extension unaccent (customers.ts:80-82)
const VN_FROM = 'àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ';
const VN_TO = [...VN_FROM].map(fold).join('');
const esc = (s: string) => s.replace(/[\\%_]/g, '\\$&');
/** Đơn hoàn tất: không tính đơn chờ tiền và đơn đã huỷ (customers.ts:25). */
const DONE = sql`sale_status NOT IN ('awaiting_payment', 'voided')`;
const DIGITS = sql`regexp_replace(c.phone, '\\D', '', 'g')`;

type Find = { q: string; day?: string; limit: number } | { phone: string } | { code: string };

/** q rỗng ⇒ khách mua gần nhất; toàn số, từ 3 chữ số ⇒ một phần SĐT (hoặc mã), trùng đúng SĐT đứng đầu; còn lại ⇒ tên đủ mọi từ hoặc mã. `day` ⇒ chỉ khách mua ngày đó, số đơn và tiền của ngày đó. */
export async function findCustomers(tx: Tx, tenantId: string, f: Find): Promise<Customer[]> {
  let where = sql`s.partner_code IS NOT NULL`, order = sql`s.last_order_at DESC, c.code`, limit = 20;
  const day = 'day' in f ? f.day : undefined;
  if ('code' in f) where = sql`c.code = ${f.code}`;
  else if ('phone' in f) { where = sql`(c.code = ${f.phone} OR ${DIGITS} = ${f.phone})`; order = sql`(c.code = ${f.phone}) DESC, c.in_catalog DESC, c.code`; } // customers.ts:84-92
  else {
    limit = f.limit;
    const digits = normalizePhone(f.q);
    if (digits.length >= 3 && /^[\d\s+.()-]+$/.test(f.q)) { // chỉ gồm số và dấu ngăn; mã khách toàn số vẫn tìm được
      where = sql`(${DIGITS} LIKE ${`%${digits}%`} OR c.code ILIKE ${`%${esc(f.q.trim())}%`})`; order = sql`(${DIGITS} = ${digits}) DESC, c.name, c.code`;
    } else if (f.q.trim()) {
      const words = fold(f.q).split(/\s+/).filter(Boolean).map((w) => `%${esc(w)}%`);
      where = sql`(c.code ILIKE ${`%${esc(f.q.trim())}%`} OR translate(lower(normalize(c.name, NFC)), ${VN_FROM}, ${VN_TO}) LIKE ALL (${words}::text[]))`; order = sql`c.name, c.code`;
    }
    if (day) where = sql`${where} AND s.partner_code IS NOT NULL`;
  }
  const { rows } = await sql<Row>`
    WITH s AS (
      SELECT partner_code, count(*)::int AS order_count, sum(total) AS total_spent, sum(debt_total) AS credit_sold, max(created_at) AS last_order_at,
             (array_agg(partner_name ORDER BY id DESC))[1] AS name, (array_agg(partner_phone ORDER BY id DESC))[1] AS phone
        FROM kiot_sale WHERE tenant_id = ${tenantId}::bigint AND partner_code <> ${WALK_IN} AND ${DONE} AND (${day ?? null}::date IS NULL OR business_date = ${day ?? null}::date)
       GROUP BY partner_code),
    c AS (
      SELECT * FROM (${profiles(tenantId)}) h
      UNION ALL
      SELECT s.partner_code, s.name, s.phone, '', '', '', NULL, false FROM s WHERE NOT EXISTS (SELECT 1 FROM cc_partners p WHERE p.tenant_id = ${tenantId}::bigint AND p.code = s.partner_code)
         AND NOT EXISTS (SELECT 1 FROM kiot_khach k WHERE k.tenant_id = ${tenantId}::bigint AND k.code = s.partner_code))
    SELECT c.*, coalesce(s.order_count, 0) AS order_count, coalesce(s.total_spent, 0)::text AS total_spent, coalesce(s.credit_sold, 0)::text AS credit_sold, s.last_order_at
      FROM c LEFT JOIN s ON s.partner_code = c.code WHERE ${where} ORDER BY ${order} LIMIT ${limit}`.execute(tx);
  return rows.map((r) => ({ ...r, total_spent: money(r.total_spent), credit_sold: money(r.credit_sold), last_order_at: r.last_order_at?.toISOString() ?? null }));
}

/** Đối tác trong danh mục đang giữ SĐT này mà quầy không dùng được: đã lưu trữ hoặc chỉ là nhà cung cấp (class-tgs-pos-customer-gateway.php:119-121). */
export async function blockedPartner(tx: Tx, tenantId: string, phone: string): Promise<{ code: string; name: string } | null> {
  return (await sql<{ code: string; name: string }>`SELECT code, name FROM cc_partners c
    WHERE tenant_id = ${tenantId}::bigint AND (code = ${phone} OR ${DIGITS} = ${phone}) AND (archived_at IS NOT NULL OR kind = 'supplier') ORDER BY code LIMIT 1`.execute(tx)).rows[0] ?? null;
}

// [2026-12-27 03:02 PM Johnny Chu - Chu Hoàng Anh] L2-KSN — mã có trong danh mục đối tác, kể cả đã lưu trữ hoặc chỉ là nhà cung cấp
export const partnerExists = async (tx: Tx, tenantId: string, code: string): Promise<boolean> =>
  (await sql`SELECT 1 FROM cc_partners WHERE tenant_id = ${tenantId}::bigint AND code = ${code}`.execute(tx)).rows.length > 0;

export interface CustomerOrder { sale_id: string; sale_no: string; quay: string; business_date: string; created_at: Date; created_by_name: string; sale_status: string; total: string; paid_total: string; debt: string; debt_remaining: string }
/** Đơn của khách, mới nhất trước; `sum_total` chỉ cộng đơn hoàn tất; đơn đã huỷ không còn nợ (actions/customer-orders.ts:28-42). */
export async function customerOrders(tx: Tx, tenantId: string, code: string, page: number, size: number): Promise<{ total: number; sum_total: string; rows: CustomerOrder[] }> {
  const agg = (await sql<{ n: number; s: string }>`SELECT count(*)::int AS n, coalesce(sum(total) FILTER (WHERE ${DONE}), 0)::text AS s
    FROM kiot_sale WHERE tenant_id = ${tenantId}::bigint AND partner_code = ${code} AND partner_code <> ${WALK_IN}`.execute(tx)).rows[0]!;
  const { rows } = await sql<CustomerOrder>`
    SELECT s.doc_ref AS sale_id, s.sale_no, q.code AS quay, to_char(s.business_date, 'YYYY-MM-DD') AS business_date, s.created_at, s.created_by_name, s.sale_status, s.total::text,
           CASE WHEN s.sale_status = 'voided' THEN 0 ELSE s.paid_total END::text AS paid_total, CASE WHEN s.sale_status = 'voided' THEN 0 ELSE s.debt_total END::text AS debt,
           CASE WHEN s.sale_status = 'voided' THEN 0 ELSE s.debt_total - ${collectedOf('s')} END::text AS debt_remaining
      FROM kiot_sale s JOIN kiot_quay q ON q.id = s.quay_id AND q.tenant_id = s.tenant_id
     WHERE s.tenant_id = ${tenantId}::bigint AND s.partner_code = ${code} AND s.partner_code <> ${WALK_IN}
     ORDER BY s.id DESC LIMIT ${size} OFFSET ${(page - 1) * size}`.execute(tx);
  return { total: agg.n, sum_total: money(agg.s), rows };
}
