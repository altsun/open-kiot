// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 11:33 AM Johnny Chu - Chu Hoàng Anh] P4-2 — hàng đợi giao: thêm việc, nhận việc (khoá có hạn), chốt kết quả. Mọi hàm là một đoạn SQL ngắn trong giao dịch của người gọi, không gọi mạng.
//   Hai worker song song: FOR UPDATE SKIP LOCKED + lease_token; chốt chỉ ăn khi còn giữ đúng token. Worker chết giữa chừng ⇒ hết hạn khoá, worker khác gửi lại CÙNG bản.
import { sql } from 'kysely';
import { dbAfterMs } from '@bizcity/platform/core/events';
import type { Tx } from '../ban-hang/nap.js';
import type { LedgerDocument } from './port.js';
import { retryDelayMs, type DeliveryStatus, type NextStep, type Settlement } from './trang-thai.js';

/** Thời gian giữ việc; phải dài hơn ngân sách một lượt gọi (KetoanApiConfig.budgetMs) + một lần chờ. */
export const LEASE_MS = 330_000;
const PENDING_POLL_MS = 5 * 60_000;
const LOOKUP_MS = 10_000;

export interface NewDelivery { docRef: string; docType: LedgerDocument['docType']; /** Số chứng từ để hiện ở màn; đơn và phiếu trả đọc từ bảng của nó. */ docNo?: string; version: number; /** Phiên bản chứng từ ở Kiot; bỏ trống = version. */ sourceVersion?: number; businessDate: string; ledger: 'post' | 'hold'; dependsOn?: string[]; code?: string; /** Phải ghi sổ nhưng chưa gửi được: chờ người. */ blocked?: boolean }
export interface ClaimedDelivery {
  id: string; doc_ref: string; doc_type: string; version: number; source_version: number; status: DeliveryStatus; payload: LedgerDocument | null; payload_hash: string | null;
  attempts: number; sent_count: number; lease_token: string; /** Đơn đã huỷ: đang báo huỷ hoặc chờ Kế toán duyệt huỷ. */ cancelling: boolean; cancel_reason: string;
}

/** Thêm một lần giao; cùng (doc_ref, version) đã có ⇒ giữ nguyên (outbox giao lặp không tạo việc thứ hai). */
export async function enqueue(tx: Tx, tenantId: string, d: NewDelivery): Promise<boolean> {
  const hold = d.ledger === 'hold', status: DeliveryStatus = hold ? 'not_configured' : d.blocked ? 'rejected_blocked' : 'queued';
  const r = await sql`INSERT INTO kiot_accounting_delivery (tenant_id, doc_ref, doc_type, version, source_version, business_date, ledger, status, next_step, depends_on, code, doc_no)
    VALUES (${tenantId}::bigint, ${d.docRef}, ${d.docType}, ${d.version}, ${d.sourceVersion ?? d.version}, ${d.businessDate}::date, ${d.ledger}, ${status},
            ${status === 'queued' ? 'send' : 'none'}, ${d.dependsOn ?? []}::text[], ${d.code ?? ''}, ${d.docNo ?? ''})
    ON CONFLICT (tenant_id, doc_ref, version, destination) DO NOTHING`.execute(tx);
  const added = Number(r.numAffectedRows ?? 0) === 1;
  if (added && !hold) await mirrorSaleStatus(tx, tenantId, d.docRef, status);
  return added;
}

// [2026-12-27 02:32 PM Johnny Chu - Chu Hoàng Anh] P4-3 — đơn đã huỷ mà Kế toán chưa huỷ xong: trên đơn là `pending` (chờ Kế toán), không là `posted` như đơn thường
/** Cột trạng thái trên đơn chỉ là bản sao để đọc nhanh; nguồn là hàng đợi. */
export async function mirrorSaleStatus(tx: Tx, tenantId: string, docRef: string, status: DeliveryStatus): Promise<void> {
  if (!docRef.startsWith('kiot.sale:')) return;
  const shown = status === 'posted' && (await sql`SELECT 1 FROM kiot_accounting_delivery WHERE tenant_id = ${tenantId}::bigint AND doc_ref = ${docRef} AND cancel_requested_at IS NOT NULL AND status <> 'cancelled' LIMIT 1`.execute(tx)).rows.length ? 'pending' : status;
  await sql`UPDATE kiot_sale SET accounting_status = ${shown}, updated_at = now()
    WHERE tenant_id = ${tenantId}::bigint AND doc_ref = ${docRef} AND accounting_status <> ${shown}`.execute(tx);
}

/** Cửa hàng có việc đến hạn và đang được phép gọi. Chạy ngoài ngữ cảnh cửa hàng (việc nền đọc mọi cửa hàng). */
export async function dueShops(tx: Tx, limit = 50): Promise<string[]> {
  return (await sql<{ tenant_id: string }>`SELECT s.tenant_id::text FROM kiot_accounting_shop s
    WHERE s.enabled AND s.paused_at IS NULL AND (s.open_until IS NULL OR s.open_until <= clock_timestamp())
      AND EXISTS (SELECT 1 FROM kiot_accounting_delivery d WHERE d.tenant_id = s.tenant_id AND d.next_step <> 'none' AND d.next_at <= clock_timestamp()
                   AND (d.lease_until IS NULL OR d.lease_until <= clock_timestamp()))
    ORDER BY s.last_ok_at NULLS FIRST LIMIT ${limit}`.execute(tx)).rows.map((r) => r.tenant_id);
}

// [2026-12-27 02:16 PM Johnny Chu - Chu Hoàng Anh] P4-2B — nhận việc báo huỷ thì ghi `unknown_timeout` TRƯỚC khi gọi mạng: Kế toán huỷ ngay khi nhận, mất trả lời mà còn `posted` là báo sai sổ.
/** Nhận việc đến hạn, cũ trước. Việc còn chờ chứng từ khác (đơn gốc, phiếu trả đối trừ) tới Kế toán thì chưa nhận. */
export async function claim(tx: Tx, tenantId: string, step: 'send' | 'lookup' | 'cancel', limit: number): Promise<ClaimedDelivery[]> {
  const { rows } = await sql<ClaimedDelivery>`
    WITH due AS (
      SELECT d.id FROM kiot_accounting_delivery d
       WHERE d.tenant_id = ${tenantId}::bigint AND d.next_step = ${step} AND d.next_at <= clock_timestamp() AND (d.lease_until IS NULL OR d.lease_until <= clock_timestamp())
         AND (${step} <> 'send' OR NOT EXISTS (
           SELECT 1 FROM unnest(d.depends_on) AS need(ref) WHERE NOT EXISTS (SELECT 1 FROM kiot_accounting_delivery x
             WHERE x.tenant_id = d.tenant_id AND x.doc_ref = need.ref AND x.status IN ('pending', 'posted'))))
       ORDER BY d.next_at, d.id LIMIT ${limit} FOR UPDATE SKIP LOCKED)
    UPDATE kiot_accounting_delivery d SET lease_token = gen_random_uuid(), lease_until = ${dbAfterMs(LEASE_MS)}, updated_at = now(),
           status = CASE ${step} WHEN 'send' THEN 'sending' WHEN 'cancel' THEN 'unknown_timeout' ELSE d.status END
      FROM due WHERE d.id = due.id
    RETURNING d.id::text, d.doc_ref, d.doc_type, d.version, d.source_version, d.status, d.payload, d.payload_hash, d.attempts, d.sent_count, d.lease_token::text,
      d.cancel_requested_at IS NOT NULL AS cancelling, d.cancel_reason`.execute(tx);
  // RETURNING không giữ thứ tự: xếp theo id để gửi cũ trước và mọi lượt chốt khoá dòng theo cùng một thứ tự
  rows.sort((a, b) => (BigInt(a.id) < BigInt(b.id) ? -1 : 1));
  if (step === 'cancel') for (const r of rows) await mirrorSaleStatus(tx, tenantId, r.doc_ref, r.status);
  return rows;
}

/** Ghi nội dung sẽ gửi TRƯỚC khi gọi mạng: từ đây lần gửi lại nào cũng đúng bản này. false = đã mất việc cho worker khác. */
export async function markSending(tx: Tx, c: ClaimedDelivery, doc: LedgerDocument, hash: string): Promise<boolean> {
  const r = await sql`UPDATE kiot_accounting_delivery SET payload = ${JSON.stringify(doc)}::jsonb, payload_hash = ${hash}, sent_count = sent_count + 1,
      first_sent_at = coalesce(first_sent_at, now()), lease_until = ${dbAfterMs(LEASE_MS)}, updated_at = now()
    WHERE id = ${c.id}::bigint AND lease_token = ${c.lease_token}::uuid`.execute(tx);
  return Number(r.numAffectedRows ?? 0) === 1;
}

/** Trạng thái cắt chuyển lúc gửi không cho gửi sổ: giữ lại, không tự gửi bù. Bản đã từng gửi thì chỉ còn được tra. */
export async function holdBack(tx: Tx, tenantId: string, c: ClaimedDelivery, code: string): Promise<void> {
  const status: DeliveryStatus = c.sent_count > 0 ? 'unknown_timeout' : 'not_configured';
  const r = await sql`UPDATE kiot_accounting_delivery SET ledger = 'hold', status = ${status}, next_step = CASE WHEN cancel_requested_at IS NOT NULL THEN 'cancel' ELSE ${c.sent_count > 0 ? 'lookup' : 'none'} END, code = ${code},
      next_at = now(), lease_token = NULL, lease_until = NULL, updated_at = now() WHERE id = ${c.id}::bigint AND lease_token = ${c.lease_token}::uuid`.execute(tx);
  if (Number(r.numAffectedRows ?? 0) === 1) await mirrorSaleStatus(tx, tenantId, c.doc_ref, status);
}

function delayMs(s: Settlement, attempts: number, rnd: number): number {
  if (s.backoff) return retryDelayMs(attempts, rnd);
  if (s.next !== 'lookup') return 0; // gồm cả báo huỷ
  return s.status === 'pending' ? PENDING_POLL_MS : attempts <= 3 ? LOOKUP_MS : retryDelayMs(attempts - 3, rnd);
}

/** Chốt kết quả một việc. false = khoá đã hết hạn và worker khác giữ việc: bỏ kết quả này, bản kia sẽ chốt. */
export async function settleDelivery(tx: Tx, tenantId: string, c: ClaimedDelivery, s: Settlement & { intakeId?: string }, rnd: number = Math.random()): Promise<boolean> {
  const settled = s.status === 'posted' || s.status === 'pending' || s.status === 'cancelled';
  const attempts = settled && !s.backoff ? 0 : c.attempts + 1;
  // bản bị giữ lại (hold) không bao giờ quay về bước gửi; đơn bị huỷ trong lúc lần gửi còn đang đi thì bước tiếp là báo huỷ
  const next = (step: NextStep) => sql`CASE WHEN cancel_requested_at IS NOT NULL AND NOT ${c.cancelling}::boolean THEN 'cancel' WHEN ledger = 'hold' AND ${step} = 'send' THEN 'none' ELSE ${step} END`;
  const r = await sql`UPDATE kiot_accounting_delivery SET status = ${s.status}, next_step = ${next(s.next)}, next_at = CASE WHEN cancel_requested_at IS NOT NULL AND NOT ${c.cancelling}::boolean THEN now() ELSE ${dbAfterMs(delayMs(s, attempts, rnd))} END, attempts = ${attempts},
      code = ${s.code.slice(0, 64)}, message = ${s.message.slice(0, 500)}, intake_id = coalesce(${s.intakeId ?? null}, intake_id),
      settled_at = CASE WHEN ${s.next} = 'none' THEN now() ELSE NULL END, lease_token = NULL, lease_until = NULL, updated_at = now()
    WHERE id = ${c.id}::bigint AND lease_token = ${c.lease_token}::uuid`.execute(tx);
  if (Number(r.numAffectedRows ?? 0) !== 1) return false;
  await mirrorSaleStatus(tx, tenantId, c.doc_ref, s.status);
  return true;
}
