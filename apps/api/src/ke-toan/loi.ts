// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 11:15 AM Johnny Chu - Chu Hoàng Anh] P4-1 — mã lỗi chặn trước khi gửi: PV1–PV6 theo hợp đồng AccountingPort mục 5, MAP_* khi thiếu dữ kiện để ánh xạ (chặn, không đoán).

export type BlockCode =
  | 'PV1_LINE_SUM' | 'PV2_TOTAL' | 'PV3_PAYMENT' | 'PV4_NUMBER' | 'PV5_LENGTH' | 'PV6_CONTENT_CHANGED'
  | 'MAP_BRANCH_MISSING' | 'MAP_METHOD_UNKNOWN' | 'MAP_OFFSET_INVALID' | 'MAP_DEBT_NO_CUSTOMER' | 'MAP_COLLECTION_MISSING' | 'MAP_SCHEMA' | 'MAP_LOSS_PURPOSE' | 'MAP_PURPOSE_UNKNOWN' | 'MAP_BRANCH_AMBIGUOUS'
  | 'SHIFT_CASH_TRANSFER';

/** Chứng từ không được gửi; hàng đợi đặt `rejected_blocked` kèm mã này. */
export class LedgerBlockedError extends Error {
  constructor(readonly code: BlockCode, message: string, readonly path = '') {
    super(message);
    this.name = 'LedgerBlockedError';
  }
}
