// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 12:33 PM Johnny Chu - Chu Hoàng Anh] L1-QR — MODEL thuần: phần chuyển khoản QR chưa thấy tiền của một đơn. Trạng thái và số tiền là của máy chủ (retail.awaiting-transfer); ở đây chỉ đếm ngược hạn mã.
import type { OrderRow } from '../orders/api';
import type { Receipt } from './api';
import { sum } from './money';

export const QR = 'QR';
/** Hỏi lại trạng thái mỗi 3 giây (open-pos@104b3075:react/src/features/checkout/QrDialog.tsx POLL_MS). */
export const QR_POLL_MS = 3000;

export const isWaiting = (o: Pick<Receipt, 'sale_status' | 'qr'>): boolean => o.sale_status === 'awaiting_payment' && o.qr !== null;
/** Còn bao nhiêu giây tới hạn mã; hết hạn ⇒ 0. */
export const secondsLeft = (expiresAt: string, now: number): number => Math.max(0, Math.ceil((Date.parse(expiresAt) - now) / 1000));
export const mmss = (s: number): string => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
/** Khoá xác nhận theo đơn: bấm lại, mất mạng gửi lại đều là một lần nhận tiền. */
export const confirmKey = (saleId: string): string => `qr-confirm-${saleId.split(':').pop()}`;
/** Cột Nợ của danh sách: phần ghi nợ + phần QR chưa về (OpenPOS orderRows.ts paidAmount: chưa báo có thì chưa tính là đã thu). */
export const unpaidOf = (r: Pick<OrderRow, 'debt' | 'qr_waiting'>): string => sum([r.debt, r.qr_waiting]);
