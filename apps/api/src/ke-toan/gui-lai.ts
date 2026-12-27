// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 12:23 PM Johnny Chu - Chu Hoàng Anh] P4-3 — đọc hàng đợi giao, gửi lại một chứng từ, tổng quan kết nối. Chỉ SQL, không gọi mạng.
//   Gửi lại không bao giờ đổi nội dung của bản đã gửi: dựng lại thấy khác thì tạo PHIÊN BẢN mới, bản cũ thành cancelled (SUPERSEDED).
import { sql } from 'kysely';
import type { Tx } from '../ban-hang/nap.js';
import { LedgerBlockedError } from './loi.js';
import { assertSendable } from './kiem-truoc.js';
import { documentHash } from './so.js';
import { loadDocument } from './nap-chung-tu.js';
import type { DeliveryStatus, NextStep } from './trang-thai.js';

/** Việc cần người: gửi lại sau khi sửa. */
export const NEEDS_PERSON: readonly DeliveryStatus[] = ['rejected_blocked', 'accepted_error'];

export interface QueueRow {
  id: string; doc_ref: string; doc_type: string; doc_no: string; version: number; business_date: string; ledger: 'post' | 'hold'; status: DeliveryStatus;
  next_step: NextStep; /** Đơn đã huỷ, Kế toán chưa xác nhận. */ cancelling: boolean; next_at: Date; attempts: number; sent_count: number; code: string; message: string; created_at: Date; settled_at: Date | null;
}
export interface QueueFilter { status?: DeliveryStatus; attention?: boolean; date?: string; beforeId?: string; limit: number }

export async function listQueue(tx: Tx, tenantId: string, f: QueueFilter): Promise<QueueRow[]> {
  return (await sql<QueueRow>`SELECT d.id::text, d.doc_ref, d.doc_type, coalesce(s.sale_no, r.return_no, '') AS doc_no, d.version, to_char(d.business_date, 'YYYY-MM-DD') AS business_date,
      d.ledger, d.status, d.next_step, (d.cancel_requested_at IS NOT NULL AND d.status <> 'cancelled') AS cancelling, d.next_at, d.attempts, d.sent_count, d.code, d.message, d.created_at, d.settled_at
    FROM kiot_accounting_delivery d
    LEFT JOIN kiot_sale s ON s.tenant_id = d.tenant_id AND s.doc_ref = replace(d.doc_ref, 'kiot.qr_receipt:', 'kiot.sale:')
    LEFT JOIN kiot_return r ON r.tenant_id = d.tenant_id AND r.doc_ref = d.doc_ref
   WHERE d.tenant_id = ${tenantId}::bigint
     AND (${f.status ?? null}::text IS NULL OR d.status = ${f.status ?? null}::text)
     AND (NOT ${f.attention ?? false}::boolean OR d.status = ANY(${[...NEEDS_PERSON]}::text[]) OR (d.status = 'pending' AND d.first_sent_at < now() - interval '24 hours'))
     AND (${f.date ?? null}::date IS NULL OR d.business_date = ${f.date ?? null}::date)
     AND (${f.beforeId ?? null}::bigint IS NULL OR d.id < ${f.beforeId ?? null}::bigint)
   ORDER BY d.id DESC LIMIT ${f.limit}`.execute(tx)).rows;
}

export interface QueueSummary { by_status: Record<string, number>; waiting: number; attention: number; held: number; pending_over_24h: number; oldest_waiting_seconds: number }
export async function queueSummary(tx: Tx, tenantId: string): Promise<QueueSummary> {
  const { rows } = await sql<{ status: DeliveryStatus; ledger: string; n: number; waiting: number; oldest: number; late: number }>`
    SELECT status, ledger, count(*)::int AS n, count(*) FILTER (WHERE next_step IN ('send', 'cancel'))::int AS waiting,
           coalesce(max(extract(epoch FROM now() - created_at)) FILTER (WHERE next_step IN ('send', 'cancel')), 0)::int AS oldest,
           count(*) FILTER (WHERE status = 'pending' AND first_sent_at < now() - interval '24 hours')::int AS late
      FROM kiot_accounting_delivery WHERE tenant_id = ${tenantId}::bigint GROUP BY status, ledger`.execute(tx);
  const out: QueueSummary = { by_status: {}, waiting: 0, attention: 0, held: 0, pending_over_24h: 0, oldest_waiting_seconds: 0 };
  for (const r of rows) {
    out.by_status[r.status] = (out.by_status[r.status] ?? 0) + r.n;
    out.waiting += r.waiting; out.pending_over_24h += r.late;
    if (r.ledger === 'hold') out.held += r.n;
    if (NEEDS_PERSON.includes(r.status)) out.attention += r.n;
    out.oldest_waiting_seconds = Math.max(out.oldest_waiting_seconds, r.oldest);
  }
  return out;
}

export type ResendResult = { doc_ref: string; result: 'queued' | 'new_version' | 'checking' | 'refused'; version: number; code: string; message: string };

export async function resend(tx: Tx, tenantId: string, docRef: string): Promise<ResendResult | null> {
  const d = (await sql<{ id: string; doc_type: string; version: number; source_version: number; status: DeliveryStatus; ledger: string; sent_count: number; payload_hash: string | null; depends_on: string[]; busy: boolean; cancelling: boolean }>`
    SELECT id::text, doc_type, version, source_version, status, ledger, sent_count, payload_hash, depends_on, (lease_until IS NOT NULL AND lease_until > clock_timestamp()) AS busy, cancel_requested_at IS NOT NULL AS cancelling
      FROM kiot_accounting_delivery WHERE tenant_id = ${tenantId}::bigint AND doc_ref = ${docRef} ORDER BY version DESC LIMIT 1 FOR UPDATE`.execute(tx)).rows[0];
  if (!d) return null;
  const say = (result: ResendResult['result'], code = '', message = '', version = d.version): ResendResult => ({ doc_ref: docRef, result, version, code, message });
  if (d.busy) return say('refused', 'IN_PROGRESS', 'Đang gửi, chờ lượt này xong');
  if (d.cancelling && d.status !== 'cancelled') { // đơn đã huỷ: chỉ báo huỷ lại hoặc tra lại, không bao giờ gửi đơn
    const asked = d.status === 'pending';
    await sql`UPDATE kiot_accounting_delivery SET next_step = ${asked ? 'lookup' : 'cancel'}, status = ${d.status === 'rejected_blocked' ? 'unknown_timeout' : d.status}, next_at = now(), attempts = 0, settled_at = NULL, code = '', message = '', updated_at = now()
      WHERE id = ${d.id}::bigint`.execute(tx);
    return say(asked ? 'checking' : 'queued', '', asked ? 'Chờ Kế toán duyệt huỷ' : 'Báo Kế toán huỷ lại');
  }
  if (d.ledger === 'hold') return say('refused', 'ON_HOLD', 'Chứng từ thuộc giai đoạn hệ khác ghi sổ, không gửi');
  if (d.status === 'posted' || d.status === 'cancelled') return say('refused', 'SETTLED', d.status === 'posted' ? 'Kế toán đã ghi sổ' : 'Chứng từ đã huỷ');
  const go = (step: 'send' | 'lookup', status: DeliveryStatus) => sql`UPDATE kiot_accounting_delivery SET next_step = ${step}, status = ${status}, next_at = now(), attempts = 0, settled_at = NULL, code = '', message = '', updated_at = now()
    WHERE id = ${d.id}::bigint`.execute(tx);
  if (d.status === 'pending') { await go('lookup', 'pending'); return say('checking'); }
  if (!NEEDS_PERSON.includes(d.status)) { // đang tự thử lại: chỉ kéo giờ hẹn về bây giờ
    await sql`UPDATE kiot_accounting_delivery SET next_at = now(), updated_at = now() WHERE id = ${d.id}::bigint`.execute(tx);
    return say('queued');
  }
  const lost = (await sql<{ ref: string }>`SELECT need.ref FROM unnest(${d.depends_on}::text[]) AS need(ref)
    WHERE NOT EXISTS (SELECT 1 FROM kiot_accounting_delivery x WHERE x.tenant_id = ${tenantId}::bigint AND x.doc_ref = need.ref AND x.ledger = 'post')`.execute(tx)).rows;
  if (lost.length) return say('refused', 'DEPENDS_ON_MISSING', `Chứng từ liên quan ${lost[0]!.ref} không nằm ở Kế toán — nhập tay ở Kế toán`);
  let hash: string;
  try {
    const m = await loadDocument(tx, tenantId, { docRef, docType: d.doc_type, version: d.version, sourceVersion: d.source_version });
    assertSendable(m.doc, m);
    hash = documentHash(m.doc);
  } catch (e) {
    if (e instanceof LedgerBlockedError) return say('refused', e.code, e.message);
    throw e;
  }
  if (d.sent_count === 0) { await go('send', 'queued'); return say('queued'); }
  if (hash === d.payload_hash) {
    // Kế toán đang giữ bản lỗi ⇒ hỏi lại trạng thái; bị từ chối (chưa lưu) ⇒ gửi lại đúng bản đó
    if (d.status === 'accepted_error') { await go('lookup', d.status); return say('checking', '', 'Nội dung không đổi: kiểm lại trạng thái ở Kế toán'); }
    await go('send', 'queued');
    return say('queued');
  }
  const next = d.version + 1;
  await sql`UPDATE kiot_accounting_delivery SET status = 'cancelled', next_step = 'none', code = 'SUPERSEDED', message = ${`Thay bằng phiên bản ${next}`}, updated_at = now() WHERE id = ${d.id}::bigint`.execute(tx);
  await sql`INSERT INTO kiot_accounting_delivery (tenant_id, doc_ref, doc_type, version, source_version, business_date, ledger, status, next_step, depends_on)
    SELECT tenant_id, doc_ref, doc_type, ${next}, source_version, business_date, 'post', 'queued', 'send', depends_on FROM kiot_accounting_delivery WHERE id = ${d.id}::bigint`.execute(tx);
  return say('new_version', '', '', next);
}
