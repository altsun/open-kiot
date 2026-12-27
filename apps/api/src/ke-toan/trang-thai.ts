// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 11:15 AM Johnny Chu - Chu Hoàng Anh] P4-1 — máy trạng thái giao chứng từ (ADR-0008 §6, hợp đồng mục 6). Thuần: kết quả của Kế toán → trạng thái Kiot + việc tiếp theo.
//   Quy tắc gốc: chỉ `posted` khi Kế toán nói posted; `unchanged` và hết giờ không bao giờ thành `posted` nếu chưa tra lại.

export const DELIVERY_STATUSES = ['not_configured', 'queued', 'sending', 'pending', 'posted', 'accepted_error', 'rejected_retryable', 'rejected_blocked',
  'unknown_timeout', 'cancelled'] as const;
export type DeliveryStatus = (typeof DELIVERY_STATUSES)[number];

export type DeliveryOutcome =
  /** Kết quả của chứng từ trong thân trả về 200 của cửa nạp. */
  | { kind: 'result'; status: 'posted' | 'pending' | 'unchanged' | 'error'; code?: string; message?: string; intakeId?: string }
  /** Tra theo docKey: missing = Kế toán không có chứng từ. */
  | { kind: 'lookup'; status: 'posted' | 'pending' | 'error' | 'cancelled' | 'missing'; code?: string; message?: string }
  /** Trả lời của lời báo huỷ: requested = đề xuất đã nằm ở Kế toán (hoặc đã huỷ từ trước), phải tra lại; missing = Kế toán không có chứng từ. */
  | { kind: 'cancel'; status: 'cancelled' | 'requested' | 'missing'; message?: string }
  /** HTTP không phải 2xx của cả lần gọi. */
  | { kind: 'http'; status: number; code?: string; message?: string; call: 'submit' | 'lookup' | 'cancel'; /** 403 của riêng loại chứng từ này, khoá vẫn dùng được cho loại khác. */ typeOnly?: boolean }
  /** Không có trả lời; `sent` = có thể đầu kia đã nhận. */
  | { kind: 'network'; sent: boolean; message?: string; call: 'submit' | 'lookup' | 'cancel' };

/** Việc tiếp theo: gửi (lại) cùng docKey + version · tra trạng thái · báo huỷ · chờ người. */
export type NextStep = 'send' | 'lookup' | 'cancel' | 'none';

export interface Settlement {
  status: DeliveryStatus;
  next: NextStep;
  /** Lùi giờ theo số lần hỏng (true) hay theo nhịp kéo trạng thái (false). */
  backoff: boolean;
  /** Dừng cả cửa hàng: khoá sai / thiếu quyền / sai địa chỉ — mọi chứng từ đều sẽ hỏng như nhau. */
  pauseShop: boolean;
  /** Lần gọi hỏng vì đầu kia (tính vào ngắt mạch của cửa hàng). */
  shopFailure: boolean;
  code: string;
  message: string;
}

const isStoreDayHold = (o: { code?: string; message?: string }) => o.code === 'SD-HOLD' || (o.message ?? '').includes('SD-HOLD');
/** Sai cấu hình kết nối, không phải lỗi của chứng từ. */
export const isConfigStatus = (s: number) => s === 401 || s === 403 || s === 404 || s === 405 || (s >= 300 && s < 400);
export const isTransient = (s: number) => s >= 500 || s === 408 || s === 425 || s === 429;

export function settle(current: DeliveryStatus, o: Exclude<DeliveryOutcome, { kind: 'cancel' }>): Settlement {
  const to = (status: DeliveryStatus, next: NextStep, x: Partial<Settlement> = {}): Settlement =>
    ({ status, next, backoff: false, pauseShop: false, shopFailure: false, code: '', message: ('message' in o ? o.message : '') ?? '', ...x });
  const known: DeliveryStatus = current === 'sending' ? 'unknown_timeout' : current;

  if (o.kind === 'network') {
    if (o.call === 'lookup') return to(known, 'lookup', { backoff: true, shopFailure: true, code: 'NETWORK' });
    return o.sent ? to('unknown_timeout', 'send', { backoff: true, shopFailure: true, code: 'TIMEOUT' })
      : to('rejected_retryable', 'send', { backoff: true, shopFailure: true, code: 'NETWORK' });
  }
  if (o.kind === 'http') {
    const code = o.code || `HTTP_${o.status}`;
    if (o.call === 'lookup') {
      // khoá thiếu documents:read: vẫn gửi được, chỉ không tra được ⇒ giữ trạng thái, không dừng cửa hàng
      return to(known, 'lookup', { backoff: true, shopFailure: isTransient(o.status), code });
    }
    // [2026-12-28 02:20 AM Johnny Chu - Chu Hoàng Anh] L3-SHIP-KT — Kế toán gác quyền theo loại chứng từ (open-ketoan document.routes.ts:337-352): thiếu quyền của loại phụ thì chỉ chứng từ đó dừng, đơn bán vẫn gửi
    if (o.status === 403 && o.typeOnly) return to('rejected_blocked', 'none', { code: 'LEDGER_PERMISSION' });
    if (isConfigStatus(o.status)) return to('queued', 'send', { pauseShop: true, code });
    if (isTransient(o.status)) return to('rejected_retryable', 'send', { backoff: true, shopFailure: true, code });
    return to('rejected_blocked', 'none', { code });
  }
  if (o.kind === 'lookup') {
    switch (o.status) {
      case 'posted': return to('posted', 'none');
      case 'cancelled': return to('cancelled', 'none', { code: o.code ?? '' });
      case 'error': return to('accepted_error', 'none', { code: o.code ?? 'POSTING_ERROR' });
      case 'pending': return to('pending', 'lookup', { code: isStoreDayHold(o) ? 'SD-HOLD' : (o.code ?? '') });
      // Kế toán chưa có ⇒ lần gửi trước không tới: gửi lại cùng khoá, cùng phiên bản. Đã từng pending / posted mà nay mất ⇒ người kiểm.
      default: return current === 'pending' || current === 'posted' ? to(current, 'none', { code: 'LEDGER_MISSING' })
        : to('rejected_retryable', 'send', { backoff: true, code: 'LEDGER_MISSING' });
    }
  }
  switch (o.status) {
    case 'posted': return to('posted', 'none');
    case 'pending': return to('pending', 'lookup', { code: isStoreDayHold(o) ? 'SD-HOLD' : (o.code ?? '') });
    case 'unchanged': return current === 'posted' ? to('posted', 'none')
      : to(current === 'pending' ? 'pending' : 'unknown_timeout', 'lookup', { code: 'UNCHANGED' });
    default: break;
  }
  // error trong lô: cổng từ chối (có intakeId), khuôn sai, xung đột phiên bản ⇒ không gửi lại; còn lại là lỗi định khoản, tra lại xem Kế toán có lưu không
  const code = o.code || 'POSTING_ERROR';
  if (o.intakeId || code === 'CONFLICT' || code === 'VALIDATION_ERROR') return to('rejected_blocked', 'none', { code });
  return to('accepted_error', 'lookup', { code });
}

/** Lỗi của cả lô mà có thể do một chứng từ ⇒ gửi lẻ từng chứng từ để không chặn oan phần còn lại. */
export const shouldSplitBatch = (httpStatus: number, size: number): boolean =>
  size > 1 && httpStatus >= 400 && httpStatus < 500 && !isConfigStatus(httpStatus) && !isTransient(httpStatus);

const RETRY_MINUTES = [2, 4, 8, 15] as const;
/** Lùi 2 / 4 / 8 / 15 phút (giữ 15), rải đều trong nửa sau của khoảng; `rnd` ∈ [0, 1). */
export function retryDelayMs(attempts: number, rnd: number): number {
  const i = Math.min(Math.max(attempts, 1), RETRY_MINUTES.length) - 1;
  const full = (RETRY_MINUTES[i] ?? 15) * 60_000;
  return Math.round(full / 2 + rnd * (full / 2));
}

/** Việc cần người: gửi lại sau khi sửa. */
export const NEEDS_PERSON: readonly DeliveryStatus[] = ['rejected_blocked', 'accepted_error'];
