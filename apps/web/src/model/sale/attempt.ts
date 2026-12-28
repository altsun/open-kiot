// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 11:10 AM Johnny Chu - Chu Hoàng Anh] P3-2 — MODEL thuần: ý định trả tiền (CheckoutAttempt). MỘT Idempotency-Key + MỘT nội dung cho một ý định; gửi lại (hết giờ, tải lại trang) dùng nguyên cả hai.
//   Ý định chỉ kết thúc khi có biên nhận, hoặc khi máy chủ trả lời dứt khoát là KHÔNG tạo đơn. Còn lại là "chưa rõ" ⇒ giữ khoá, khoá giỏ.
//   Lõi (@bizcity/platform core/actions runAction) tra khoá SAU bước vé + quyền + khuôn đầu vào: 401 / thiếu quyền / sai khuôn ở lần gửi lại KHÔNG chứng minh
//   lần gửi trước chưa tạo đơn. Lõi giữ khoá 7 ngày; quá hạn thì cùng khoá sẽ tạo đơn MỚI ⇒ không gửi lại nữa, phải tra đơn.
import type { CartTab } from './cart';
import { partnerFields, type CartCustomer, type PartnerFields } from './customer';
import { fullTotal, type ReturnPart } from './exchange';
import { discountOf } from './manual';
import { redeemFields } from './points';
import { minus, sign, sum } from './money';
import type { PromoAsk } from './promo';
import type { Quote } from './api';
import type { VoucherPay } from './vouchers';

export interface PaymentPart { method: string; amount: string; tendered?: string; /** Voucher giấy: mỗi loại một phần, tiền = mệnh giá × số tờ. */ voucher_type?: string; voucher_count?: number }
export interface ConfirmBody extends PartnerFields {
  quay: string;
  lines: { line_key: string; item_id: string; unit: string; qty: string; discount_gross?: string; is_gift?: true; manual_reason?: string }[];
  payments: PaymentPart[];
  /** Phần ghi nợ; Σ payments + debt = tổng. */
  debt?: string;
  /** Phần QR chưa thấy tiền ⇒ máy chủ lập đơn chờ (retail.awaiting-transfer R01). */
  qr_wait?: true;
  /** Lựa chọn khuyến mại đang hiện; máy chủ tính lại, khác thì PROMO_CHANGED. */
  promo?: PromoAsk;
  /** Phần thưởng đổi bằng điểm. */
  redeem?: string[];
  /** Mã voucher cửa hàng / hãng máy chủ đã áp ở báo giá đang hiện. */
  vouchers?: string[];
  /** Ghi chú tổng, nguồn bán. */
  note?: string;
  source?: string;
  /** Đơn online của hoá đơn này. */
  online_id?: string;
  /** Tiền ship thu hộ; payments gồm cả phần này, expected_total thì không. */
  ship_collect?: string;
  expected_total: string;
}
export interface Attempt { key: string; body: ConfirmBody; startedAt: number; /** Số lần đã rời máy (ghi xuống trước khi gửi). */ sends: number; /** Báo giá khách đã thấy lúc bấm trả tiền; chỉ giữ khi cửa hàng cho bán lúc mất mạng (retail.offline-counter R12). */ shown?: Quote; /** Đổi hàng: phiếu hoàn ghi cùng một lần với đơn (retail.sale-return R07). */ exchange?: ReturnPart; /** Phần voucher hãng trả thay: khách trả tổng đơn trừ phần này. */ brandPaid?: string }

/** Ngắn hơn hạn giữ khoá 7 ngày của lõi một ngày. */
export const KEY_SAFE_MS = 6 * 24 * 3600_000;
/** Tự gửi lại cùng khoá khi lỗi mạng: open-pos@104b3075:react/src/api/orders.ts:8. */
export const RETRY_WAITS_MS = [500, 1000, 2000] as const;

export const saleLines = (t: Pick<CartTab, 'lines'>): ConfirmBody['lines'] =>
  t.lines.map((l) => ({ line_key: l.key, item_id: l.itemId, unit: l.unit, qty: l.qty,
    ...(l.gift ? { is_gift: true as const } : l.discount ? { discount_gross: discountOf(l) } : {}), ...(l.reason ? { manual_reason: l.reason } : {}) }));

/** Ghi nợ: số nợ và người nợ (khách lẻ nhập ngay trong hộp tiền mặt). */
export interface Owe { amount: string; customer: CartCustomer }

/** `due` = tiền khách trả lần này; tổng đơn = due − tiền ship + tiền hàng trả (đơn đổi) + voucher hãng trả thay. */
export function newAttempt(quay: string, tab: CartTab, payments: PaymentPart[], due: string, env: { now: number; id: () => string }, owe?: Owe, promo?: PromoAsk, source?: string, voucher?: VoucherPay, ship = '0'): Attempt {
  const own = sign(ship) > 0 ? minus(due, ship) : due;
  return { key: env.id(), body: { quay, lines: saleLines(tab), payments, ...(owe ? { debt: owe.amount } : {}), ...(payments.some((p) => p.method === 'QR') ? { qr_wait: true as const } : {}), ...partnerFields(owe?.customer ?? tab.customer), ...(promo ? { promo } : {}), ...redeemFields(tab), ...(voucher ? { vouchers: voucher.codes } : {}), ...(tab.note?.trim() ? { note: tab.note.trim() } : {}), ...(source ? { source } : {}), ...(tab.online ? { online_id: tab.online.id } : {}), ...(sign(ship) > 0 ? { ship_collect: ship } : {}), expected_total: voucher ? sum([fullTotal(own, tab.exchange), voucher.paid]) : fullTotal(own, tab.exchange) }, startedAt: env.now, sends: 0, ...(voucher && voucher.paid !== '0' ? { brandPaid: voucher.paid } : {}), ...(tab.exchange ? { exchange: tab.exchange.part } : {}) };
}

export const markSent = (a: Attempt): Attempt => ({ ...a, sends: a.sends + 1 });

/** Mở lại máy bán mà còn ý định dở: chờ người bấm Gửi lại (như OpenPOS); quá hạn giữ khoá ⇒ cấm gửi. */
export const isExpired = (a: Attempt, now: number): boolean => now - a.startedAt >= KEY_SAFE_MS;

export interface ServerError { status?: number; code?: string; message?: string; details?: Record<string, unknown> }

/** Mã nghiệp vụ: details.code; không có thì mã trong ngoặc cuối câu (Errors.forbidden của lõi chưa nhận details); cuối cùng là mã phong bì. */
// [2026-12-28 03:17 AM Johnny Chu - Chu Hoàng Anh] L1-HET-GIO — hết giờ chờ là DOMException, code của nó là SỐ 23: coi như mất kết nối; trả số ra thì màn đọc mã bị hỏng cả trang
export function errorCode(e: unknown): string {
  const x = (e ?? {}) as ServerError;
  const d = x.details?.code;
  if (typeof d === 'string') return d;
  return /\(([A-Z][A-Z0-9_]{3,})\)\s*$/.exec(x.message ?? '')?.[1] ?? (typeof x.code === 'string' ? x.code : 'NETWORK_ERROR');
}
/** Dòng hàng máy chủ nêu trong lỗi. */
export const errorLine = (e: unknown): unknown => ((e ?? {}) as ServerError).details?.line_key;

// [2026-12-28 10:35 PM Johnny Chu - Chu Hoàng Anh] L1-DON-DA-GHI — khoá của lần trả tiền này đã có đơn (đơn gửi bù đã ghi trước): là đã bán, mở lại giỏ thì thu tiền khách lần hai
/** Mã đơn máy chủ nói đã ghi cho khoá này; null = lỗi khác hoặc máy chủ không nêu mã đơn. */
export function recordedSale(e: unknown): string | null {
  const id = errorCode(e) === 'SALE_ALREADY_RECORDED' ? ((e ?? {}) as ServerError).details?.sale_id : null;
  return typeof id === 'string' && id ? id : null;
}

/** Lỗi do chính handler bán trả (đã qua lớp chống trùng) ⇒ chắc chắn khoá này chưa có đơn. */
function fromHandler(e: ServerError): boolean {
  if (e.code === 'CONFLICT' || e.code === 'NOT_FOUND') return true;
  if (e.code === 'VALIDATION_ERROR') return typeof e.details?.code === 'string';
  if (e.code === 'FORBIDDEN') return e.details?.permission === undefined;
  return false;
}

/**
 * rejected: chắc chắn không có đơn ⇒ mở giỏ, lần bấm sau là ý định mới.
 * uncertain: không biết ⇒ giữ ý định, gửi lại cùng khoá.
 */
export function classify(err: unknown, sends: number): 'rejected' | 'uncertain' {
  const e = (err ?? {}) as ServerError;
  const s = e.status ?? 0;
  if (s < 400 || s >= 500 || s === 408 || s === 425 || s === 429) return 'uncertain';
  if (!e.code || e.code === 'NETWORK_ERROR') return 'uncertain';
  if (e.code === 'IDEMPOTENCY_CONFLICT' || errorCode(e) === 'SALE_ALREADY_RECORDED') return 'uncertain';
  if (sends <= 1) return 'rejected';
  return fromHandler(e) ? 'rejected' : 'uncertain';
}
