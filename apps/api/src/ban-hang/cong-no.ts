// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 03:30 PM Johnny Chu - Chu Hoàng Anh] L2-TNO — nợ của khách theo từng đơn bán ở Kiot (open-ketoan modules/pos/api/debt.ts:36-58). Kiot không có số dư 131: còn nợ = nợ lúc bán − phần đã thu tại quầy; kế toán thu bên Open Kế toán thì Kiot chưa biết.
import { sql, type RawBuilder } from 'kysely';
import type { Tx } from './nap.js';

/** Phần đã thu nợ của đơn `sale` (tên bảng hoặc bí danh trong câu gọi). */
export const collectedOf = (sale: string): RawBuilder<string> =>
  sql`(SELECT coalesce(sum(a.amount), 0) FROM kiot_debt_allocation a WHERE a.tenant_id = ${sql.ref(`${sale}.tenant_id`)} AND a.sale_id = ${sql.ref(`${sale}.id`)})`;

export interface DebtOrderRow { id: string; sale_id: string; sale_no: string; quay: string; business_date: string; sale_status: string; total: string; debt: string; collected: string; remaining: string }
/** Đơn còn nợ của khách, cũ trước. `lock`: khoá các đơn để hai quầy thu cùng lúc không thu trùng. */
export async function debtOrders(tx: Tx, tenantId: string, partner: string, lock = false): Promise<DebtOrderRow[]> {
  // khoá trước rồi mới đọc phần đã thu bằng câu riêng: câu có FOR UPDATE vẫn thấy phiếu thu của lúc nó bắt đầu chờ
  if (lock) await sql`SELECT id FROM kiot_sale WHERE tenant_id = ${tenantId}::bigint AND partner_code = ${partner} AND debt_total > 0 ORDER BY id FOR UPDATE`.execute(tx);
  return (await sql<DebtOrderRow>`
    SELECT * FROM (SELECT s.id::text, s.doc_ref AS sale_id, s.sale_no, q.code AS quay, to_char(s.business_date, 'YYYY-MM-DD') AS business_date, s.sale_status, s.total::text, s.debt_total::text AS debt,
             ${collectedOf('s')}::text AS collected, (s.debt_total - ${collectedOf('s')})::text AS remaining, s.id AS ord
        FROM kiot_sale s JOIN kiot_quay q ON q.id = s.quay_id AND q.tenant_id = s.tenant_id
       WHERE s.tenant_id = ${tenantId}::bigint AND s.partner_code = ${partner} AND s.debt_total > 0 AND s.sale_status NOT IN ('awaiting_payment', 'voided')) x
     WHERE x.remaining::numeric > 0 ORDER BY x.business_date, x.ord`.execute(tx)).rows;
}

export interface SaleCollection { receipt_no: string; method: string; amount: string; reference: string; note: string; quay: string; created_by_name: string; created_at: Date }
/** Các lần thu nợ đã trừ vào một đơn, cũ trước. */
export const collectionsOf = async (tx: Tx, tenantId: string, saleId: string): Promise<SaleCollection[]> =>
  (await sql<SaleCollection>`SELECT r.receipt_no, r.method_code AS method, a.amount::text, r.reference, r.note, q.code AS quay, r.created_by_name, r.created_at
      FROM kiot_debt_allocation a JOIN kiot_debt_receipt r ON r.id = a.receipt_id AND r.tenant_id = a.tenant_id JOIN kiot_quay q ON q.id = r.quay_id AND q.tenant_id = r.tenant_id
     WHERE a.tenant_id = ${tenantId}::bigint AND a.sale_id = ${saleId}::bigint ORDER BY a.id`.execute(tx)).rows;
