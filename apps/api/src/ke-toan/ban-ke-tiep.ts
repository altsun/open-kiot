// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 02:58 PM Johnny Chu - Chu Hoàng Anh] P4-3Z — chứng từ đổi nội dung SAU khi đã gửi: xếp phiên bản kế tiếp của cùng docKey, Kế toán đảo bút toán cũ rồi ghi lại.
//   Theo module pos: open-ketoan@e387cf7f4:modules/pos/api/actions/order-move-to-z.ts:41-46, 73-82. Khác: pos ghi sổ ngay trong lần chuyển, Kiot xếp hàng nên quầy không chờ Kế toán.
import { sql } from 'kysely';
import type { Tx } from '../ban-hang/nap.js';
import { mayPost } from './duoc-ghi.js';
import { enqueue, mirrorSaleStatus, type NewDelivery } from './hang-doi.js';
import { LedgerBlockedError } from './loi.js';
import { loadDocument } from './nap-chung-tu.js';
import { documentHash } from './so.js';
import { NEEDS_PERSON, type DeliveryStatus } from './trang-thai.js';

/** Thay bản đã gửi bằng phiên bản kế tiếp. Bỏ luôn khoá việc: lần gửi bản cũ còn đang đi về sau cũng không chốt đè được. */
export async function supersede(tx: Tx, id: string, next: number, sourceVersion: number): Promise<void> {
  await sql`UPDATE kiot_accounting_delivery SET status = 'cancelled', next_step = 'none', code = 'SUPERSEDED', message = ${`Thay bằng phiên bản ${next}`}, settled_at = now(),
      lease_token = NULL, lease_until = NULL, updated_at = now() WHERE id = ${id}::bigint`.execute(tx);
  await sql`INSERT INTO kiot_accounting_delivery (tenant_id, doc_ref, doc_type, version, source_version, business_date, ledger, status, next_step, depends_on, doc_no)
    SELECT tenant_id, doc_ref, doc_type, ${next}, ${sourceVersion}, business_date, 'post', 'queued', 'send', depends_on, doc_no FROM kiot_accounting_delivery WHERE id = ${id}::bigint`.execute(tx);
}

// [2026-12-27 03:10 PM Johnny Chu - Chu Hoàng Anh] P4-3CT — phiếu có nhiều phiên bản ở Kiot (phiếu chuyển tiền sửa trong ngày): mỗi phiên bản một sự kiện, sự kiện có thể tới lặp hoặc ngược thứ tự
/** Xếp phiên bản `sourceVersion` của phiếu. Đã có bản bằng hoặc mới hơn ⇒ bỏ qua; bản cũ chưa xong thì thôi gửi, bản cũ đã ở Kế toán thì được thay. Số bản gửi = lớn nhất + 1. */
export async function enqueueVersion(tx: Tx, tenantId: string, d: Omit<NewDelivery, 'version'> & { sourceVersion: number }): Promise<boolean> {
  await sql`SELECT pg_advisory_xact_lock(hashtextextended(${`kiot.accounting:${tenantId}:${d.docRef}`}, 0))`.execute(tx); // hai phiên bản đầu tới cùng lúc: chưa có dòng nào để khoá
  const { rows } = await sql<{ id: string; version: number; source_version: number; ledger: string; status: DeliveryStatus }>`SELECT id::text, version, source_version, ledger, status FROM kiot_accounting_delivery
    WHERE tenant_id = ${tenantId}::bigint AND doc_ref = ${d.docRef} ORDER BY version DESC FOR UPDATE`.execute(tx);
  const last = rows[0];
  if (!last) return enqueue(tx, tenantId, { ...d, version: 1 });
  if (last.source_version >= d.sourceVersion) return false;
  // bản trước thuộc giai đoạn hệ khác ghi sổ thì bản sửa của nó cũng không gửi bù
  if (last.ledger === 'hold' || d.ledger === 'hold') return enqueue(tx, tenantId, { ...d, version: last.version + 1, ledger: 'hold', code: d.code ?? 'CUTOVER_NO_POST' });
  await supersede(tx, last.id, last.version + 1, d.sourceVersion);
  return true;
}

export type ChangeResult = 'new_version' | 'reads_at_send' | 'unchanged' | 'not_in_ledger' | 'needs_person';

/** Chứng từ (đơn, phiếu thu) vừa đổi nội dung gửi sổ. Gọi lặp không tạo bản thừa: so với đúng nội dung đã gửi. */
export async function contentChanged(tx: Tx, tenantId: string, docRef: string): Promise<ChangeResult> {
  const d = (await sql<{ id: string; version: number; source_version: number; doc_type: string; kiot_version: number; status: DeliveryStatus; ledger: string; sent_count: number; payload_hash: string | null; cancelling: boolean }>`
    SELECT d.id::text, d.doc_type, d.version, d.source_version, coalesce(s.version, d.source_version) AS kiot_version, d.status, d.ledger, d.sent_count, d.payload_hash, d.cancel_requested_at IS NOT NULL AS cancelling
      FROM kiot_accounting_delivery d LEFT JOIN kiot_sale s ON s.tenant_id = d.tenant_id AND s.doc_ref = d.doc_ref
     WHERE d.tenant_id = ${tenantId}::bigint AND d.doc_ref = ${docRef} ORDER BY d.version DESC LIMIT 1 FOR UPDATE OF d`.execute(tx)).rows[0];
  // chưa xếp hàng: nội dung đọc lúc gửi nên đã có thay đổi này
  if (!d) return 'reads_at_send';
  if (d.ledger === 'hold' || d.cancelling || d.status === 'cancelled') return 'not_in_ledger';
  if (d.sent_count === 0) { // worker có thể đang chuẩn bị nội dung cũ: thu lại việc, lượt sau đọc nội dung mới
    await sql`UPDATE kiot_accounting_delivery SET lease_token = NULL, lease_until = NULL, updated_at = now() WHERE id = ${d.id}::bigint AND lease_token IS NOT NULL`.execute(tx);
    return 'reads_at_send';
  }
  if (NEEDS_PERSON.includes(d.status)) return 'needs_person'; // người bấm Gửi lại thì nội dung được dựng lại (gui-lai.ts)
  try {
    const m = await loadDocument(tx, tenantId, { docRef, docType: d.doc_type, version: d.version, sourceVersion: d.source_version });
    if (documentHash(m.doc) === d.payload_hash) return 'unchanged';
    // cửa hàng không còn để Kiot ghi sổ: bản ở Kế toán giữ nguyên, không xếp bản sẽ bị giữ lại
    if (!(await mayPost(tx, tenantId, m.scope))) return 'not_in_ledger';
  } catch (e) {
    if (!(e instanceof LedgerBlockedError)) throw e; // chặn ở ánh xạ: vẫn xếp bản mới, bước gửi chặn kèm lý do cho người sửa
  }
  await supersede(tx, d.id, d.version + 1, d.kiot_version);
  await mirrorSaleStatus(tx, tenantId, docRef, 'queued');
  return 'new_version';
}
