// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 09:59 PM Johnny Chu - Chu Hoàng Anh] P5-KSO — phiếu lập trước hoặc đúng mốc khoá sổ của chi nhánh thì đóng băng: không thu thêm, không sửa hình thức, không gửi thuế. PORT open-pos-backend@b607b66a:functions/class-tgs-book-close.php:129-162; chỗ gọi theo open-pos@104b3075:functions/ajax/class-tgs-pos-ajax-order.php:63, class-tgs-pos-ajax-receipt-method.php:63.
import { sql, type RawBuilder } from 'kysely';
import { Errors } from '@bizcity/platform/core/errors';
import type { Tx } from '../ban-hang/nap.js';

/** Phiếu cần xét: đơn bán (id, hoặc mã chứng từ kiot.sale:…), các đơn của một phiếu thu nợ, phiếu trả, hoặc chứng từ của một bản ghi hoá đơn. */
export type Subject = { sales: readonly string[] } | { sale: string } | { receipt: string } | { returnId: string } | { einvoice: string };
const docsOf = (t: string, s: Subject): RawBuilder<unknown> => {
  if ('sales' in s) return sql`SELECT sale_no AS no, created_at, quay_id FROM kiot_sale WHERE tenant_id = ${t}::bigint AND id = ANY(${[...s.sales]}::bigint[])`;
  if ('sale' in s) return sql`SELECT sale_no AS no, created_at, quay_id FROM kiot_sale WHERE tenant_id = ${t}::bigint AND doc_ref = ${s.sale}`;
  if ('receipt' in s) return sql`SELECT s.sale_no AS no, s.created_at, s.quay_id FROM kiot_debt_allocation a JOIN kiot_sale s ON s.id = a.sale_id AND s.tenant_id = a.tenant_id WHERE a.tenant_id = ${t}::bigint AND a.receipt_id = ${s.receipt}::bigint`;
  if ('returnId' in s) return sql`SELECT return_no AS no, created_at, quay_id FROM kiot_return WHERE tenant_id = ${t}::bigint AND id = ${s.returnId}::bigint`;
  return sql`SELECT coalesce(r.return_no, s.sale_no) AS no, coalesce(r.created_at, s.created_at) AS created_at, coalesce(r.quay_id, s.quay_id) AS quay_id FROM kiot_einvoice e JOIN kiot_sale s ON s.id = e.sale_id AND s.tenant_id = e.tenant_id
    LEFT JOIN kiot_return r ON r.id = e.return_id AND r.tenant_id = e.tenant_id WHERE e.tenant_id = ${t}::bigint AND e.id = ${s.einvoice}::bigint`;
};
/** Mốc dạng giờ Việt Nam: 17:00:00 31/12/2026. */
export const LABEL = sql`to_char(k.closed_at AT TIME ZONE 'Asia/Ho_Chi_Minh', 'HH24:MI:SS DD/MM/YYYY')`;

/** Câu báo khi phiếu đã khoá; null = còn mở. So theo giây như hệ cũ. */
export async function bookClosed(tx: Tx, tenantId: string, s: Subject): Promise<string | null> {
  const { rows } = await sql<{ no: string; label: string }>`SELECT d.no, ${LABEL} AS label FROM (${docsOf(tenantId, s)}) d JOIN kiot_quay q ON q.id = d.quay_id AND q.tenant_id = ${tenantId}::bigint
     JOIN kiot_khoa_so k ON k.tenant_id = q.tenant_id AND k.chi_nhanh = q.chi_nhanh WHERE date_trunc('second', d.created_at) <= k.closed_at ORDER BY d.created_at LIMIT 5`.execute(tx);
  return rows.length ? `Đã khoá sổ đến ${rows[0]!.label}. ${rows.map((r) => r.no).join(', ')} lập trước mốc này nên không sửa, không thu thêm và không gửi thuế được nữa` : null;
}
const KEY = (t: string) => `kiot_khoa_so:${t}`;
/** Gọi trong giao dịch ghi, sau khi đã khoá phiếu. Giữ khoá chung tới hết giao dịch: ai đặt mốc phải chờ việc này xong, nên đặt xong là không còn việc nào lọt. */
export async function assertBookOpen(tx: Tx, tenantId: string, s: Subject): Promise<void> {
  await sql`SELECT pg_advisory_xact_lock_shared(hashtextextended(${KEY(tenantId)}, 0))`.execute(tx);
  const message = await bookClosed(tx, tenantId, s);
  if (message) throw Errors.conflict(message, { code: 'BOOK_CLOSED' });
}
/** Mốc khoá sổ đã qua giờ `at` của chi nhánh chưa; giữ khoá chung như assertBookOpen. Trả câu báo, null = còn mở. */
export async function closedAt(tx: Tx, tenantId: string, branch: string, at: Date): Promise<string | null> {
  await sql`SELECT pg_advisory_xact_lock_shared(hashtextextended(${KEY(tenantId)}, 0))`.execute(tx);
  const r = (await sql<{ label: string }>`SELECT ${LABEL} AS label FROM kiot_khoa_so k WHERE k.tenant_id = ${tenantId}::bigint AND k.chi_nhanh = ${branch} AND date_trunc('second', ${at}::timestamptz) <= k.closed_at`.execute(tx)).rows[0];
  return r ? `Chi nhánh đã khoá sổ đến ${r.label}` : null;
}
export const lockForSetting = (tx: Tx, tenantId: string) => sql`SELECT pg_advisory_xact_lock(hashtextextended(${KEY(tenantId)}, 0))`.execute(tx);
