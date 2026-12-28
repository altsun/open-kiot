// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 11:15 AM Johnny Chu - Chu Hoàng Anh] P4-1 — AccountingPort (ADR-0008 §1): nghiệp vụ và hàng đợi chỉ biết cổng này, không biết HTTP. Đặt ở apps/api thay vì packages/retail-kernel
//   (chỗ ADR ghi) vì cổng nói bằng khuôn IngestDocument của @bizcity/contracts, còn retail-kernel là gói thuần không phụ thuộc lõi.
import type { IngestDocument } from '@bizcity/contracts';
import type { DeliveryOutcome } from './trang-thai.js';

/** Chứng từ đã ánh xạ, sẵn sàng gửi. */
export type LedgerDocument = Extract<IngestDocument, { docType: 'sale' | 'sale_return' | 'customer_payment' | 'cash_transfer' | 'transfer' | 'stock_adjustment' | 'manual_journal' }>;

/** Kết quả của một chứng từ trong lần gọi, khoá theo docKey. */
export type SubmitResult = ReadonlyMap<string, DeliveryOutcome>;

/** Khoá + phiên bản đang hỏi: bản cũ hơn ở Kế toán không phải câu trả lời cho bản này. */
export interface DocumentKey { docKey: string; version: number }

export interface PreflightResult {
  ok: boolean;
  findings: { code: string; path: string; message: string; blocking: boolean }[];
}

/** serverTime: giờ máy chủ Kế toán lúc trả lời, để báo lệch giờ. */
export interface TenantInfo { code: string; name: string; serverTime?: Date }

/** Một chứng từ của Kiot đang nằm ở Kế toán (đối soát ngày). total là số thập phân dạng chuỗi. */
export interface LedgerDayRow { docKey: string; docNo: string; status: 'posted' | 'pending' | 'error' | 'cancelled'; total: string }

/** Đọc danh sách của Kế toán (danh mục, xác nhận nhận tiền); ném KetoanApiError khi không đọc được. */
export interface LedgerReader { list(path: string): Promise<Record<string, unknown>[]> }

export interface AccountingPort extends LedgerReader {
  /** Kiểm thử một chứng từ ở Kế toán, không lưu. */
  preflight(doc: LedgerDocument): Promise<PreflightResult>;
  /** Gửi một lô; mọi docKey trong lô đều có kết quả (không ném vì lỗi mạng / HTTP). */
  submit(docs: readonly LedgerDocument[]): Promise<SubmitResult>;
  /** Tra trạng thái thật theo docKey; dùng sau `unchanged`, hết giờ và cho chứng từ `pending`. */
  status(keys: readonly DocumentKey[]): Promise<SubmitResult>;
  /** Báo huỷ chứng từ đã gửi. Kế toán tự động thì huỷ luôn, chờ duyệt thì thành đề xuất huỷ; gọi lặp không huỷ hai lần. */
  cancel(items: readonly { docKey: string; reason: string }[]): Promise<SubmitResult>;
  /** Tenant ở đầu kia, để so với cấu hình trước khi bật gửi. */
  tenantInfo(): Promise<TenantInfo>;
  /** Mọi chứng từ nguồn Kiot có ngày chứng từ này; ném khi không đọc đủ (đối soát thiếu trang là đối soát sai). */
  day(date: string): Promise<LedgerDayRow[]>;
}
