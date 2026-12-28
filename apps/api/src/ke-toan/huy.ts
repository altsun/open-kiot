// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 12:32 PM Johnny Chu - Chu Hoàng Anh] P4-2 — đơn chờ tiền QR bị huỷ: chưa gửi thì rút khỏi hàng đợi, đã gửi thì báo Kế toán huỷ. Theo module pos: open-ketoan@e387cf7f4:modules/pos/api/ghi-so.ts:101-113, actions/order-cancel.ts:41;
//   đầu kia là packages/kernel/src/modules/documents/document.service.ts:380-398 (tự động ⇒ đảo bút toán ngay, chờ duyệt ⇒ đề xuất huỷ).
import { sql } from 'kysely';
import type { Tx } from '../ban-hang/nap.js';
import { mirrorSaleStatus } from './hang-doi.js';
import { saleOfShip } from './tien-ship.js';
import { isConfigStatus, isTransient, type DeliveryOutcome, type DeliveryStatus, type NextStep, type Settlement } from './trang-thai.js';

/** Kế toán nói "không có" bao nhiêu lần liền thì tin: lần gửi trước đó có thể còn đang chạy ở đầu kia. */
const MISSING_TRIES = 3;

/** Ghi nhận đơn đã huỷ. Gọi lặp không đổi gì. false = chứng từ không có trong hàng đợi. */
export async function withdraw(tx: Tx, tenantId: string, docRef: string, reason: string): Promise<boolean> {
  const { rows } = await sql<{ id: string; sent_count: number; cancelling: boolean; status: DeliveryStatus }>`SELECT id::text, sent_count, cancel_requested_at IS NOT NULL AS cancelling, status
    FROM kiot_accounting_delivery WHERE tenant_id = ${tenantId}::bigint AND doc_ref = ${docRef} ORDER BY id FOR UPDATE`.execute(tx);
  // bản cũ từng gửi, bản thay thế chưa gửi: Kế toán có thể đang giữ bản cũ nên vẫn phải báo huỷ
  const everSent = rows.some((d) => d.sent_count > 0);
  for (const d of rows) {
    if (d.cancelling || d.status === 'cancelled') continue;
    if (!everSent) {
      // bỏ luôn khoá việc: worker đang chuẩn bị đơn này sẽ thấy mất việc ở markSending và không gửi
      await sql`UPDATE kiot_accounting_delivery SET status = 'cancelled', next_step = 'none', code = 'VOIDED_BEFORE_SEND', message = ${reason.slice(0, 500)}, settled_at = now(), lease_token = NULL, lease_until = NULL, updated_at = now()
        WHERE id = ${d.id}::bigint`.execute(tx);
      await mirrorSaleStatus(tx, tenantId, docRef, 'cancelled');
    } else {
      // lần gửi đang đi vẫn giữ khoá: chỉ báo huỷ sau khi nó chốt hoặc hết hạn khoá
      await sql`UPDATE kiot_accounting_delivery SET cancel_requested_at = now(), cancel_reason = ${reason.slice(0, 500)}, next_step = 'cancel', next_at = now(), attempts = 0,
          lease_token = CASE WHEN sent_count > 0 THEN lease_token END, lease_until = CASE WHEN sent_count > 0 THEN lease_until END, updated_at = now()
         WHERE id = ${d.id}::bigint`.execute(tx);
      if (d.status === 'posted') await mirrorSaleStatus(tx, tenantId, docRef, d.status);
    }
  }
  return rows.length > 0;
}

/** Ngay trước lần gửi đầu: đơn đã huỷ mà sự kiện huỷ chưa tới hàng đợi thì rút luôn, khỏi gửi đi rồi báo huỷ. */
export async function withdrawIfVoided(tx: Tx, tenantId: string, c: { doc_ref: string; doc_type: string; sent_count: number }): Promise<boolean> {
  const saleRef = c.doc_type === 'sale' ? c.doc_ref : saleOfShip(c.doc_ref);
  if (!saleRef || c.sent_count > 0) return false;
  const { rows } = await sql<{ reason: string }>`SELECT void_reason AS reason FROM kiot_sale WHERE tenant_id = ${tenantId}::bigint AND doc_ref = ${saleRef} AND sale_status = 'voided'`.execute(tx);
  return rows[0] ? withdraw(tx, tenantId, c.doc_ref, rows[0].reason) : false;
}

/** Chốt một chứng từ đang huỷ, từ trả lời của lời báo huỷ hoặc lần tra sau đó. Chỉ `cancelled` khi Kế toán nói đã huỷ, hoặc nhiều lần nói không có.
 *  `current` của lời báo huỷ luôn là `unknown_timeout` (claim ghi trước khi gọi): chưa có trả lời thì giữ nguyên là chưa rõ, không quay về `posted`. */
export function settleCancel(current: DeliveryStatus, attempts: number, o: DeliveryOutcome): Settlement {
  const to = (status: DeliveryStatus, next: NextStep, x: Partial<Settlement> = {}): Settlement =>
    ({ status, next, backoff: false, pauseShop: false, shopFailure: false, code: '', message: ('message' in o ? o.message : '') ?? '', ...x });
  if (o.kind === 'network') return to(current, o.call === 'lookup' ? 'lookup' : 'cancel', { backoff: true, shopFailure: true, code: 'NETWORK' });
  if (o.kind === 'http') {
    const code = `CANCEL_${o.code || `HTTP_${o.status}`}`;
    if (o.call === 'lookup') return to(current, 'lookup', { backoff: true, shopFailure: isTransient(o.status), code });
    if (isTransient(o.status)) return to(current, 'cancel', { backoff: true, shopFailure: true, code });
    // 403 là thiếu quyền huỷ riêng loại chứng từ này: không dừng việc gửi của cả cửa hàng
    if (isConfigStatus(o.status) && o.status !== 403) return to(current, 'cancel', { pauseShop: true, code });
    return to('rejected_blocked', 'none', { code });
  }
  if (o.status === 'cancelled') return to('cancelled', 'none');
  if (o.status === 'missing') return attempts + 1 >= MISSING_TRIES ? to('cancelled', 'none', { code: 'LEDGER_MISSING' }) : to(current, 'cancel', { backoff: true, code: 'LEDGER_MISSING' });
  if (o.status === 'requested' || o.status === 'pending') return to('pending', 'lookup', { code: 'CANCEL_PENDING' });
  // tra ra posted / error dù đã báo huỷ: đề xuất huỷ không còn ở đó ⇒ báo lại
  return to(current, 'cancel', { backoff: true, code: 'CANCEL_NOT_APPLIED' });
}
