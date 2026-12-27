// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 11:15 AM Johnny Chu - Chu Hoàng Anh] P4-1 — PV4: khuôn Kế toán nhận JS number; chỉ đổi khi số đọc ngược lại đúng từng chữ số, không thì chặn.
import { bodyHash } from '@bizcity/platform/core/sync-wire';
import { DecimalError, SCALE, toScaled } from '@open-kiot/retail-kernel';
import { LedgerBlockedError } from './loi.js';

/** "1234.50" ⇒ 1234.5; mất số hoặc không phải số thập phân thuần ⇒ PV4. */
export function exactNumber(value: string, path: string, scale: number = SCALE.money): number {
  const n = Number(value);
  try {
    if (Number.isFinite(n) && toScaled(String(n), scale) === toScaled(value, scale)) return n;
  } catch (e) {
    if (!(e instanceof DecimalError)) throw e;
  }
  throw new LedgerBlockedError('PV4_NUMBER', `Số "${value}" không đổi được sang dạng Kế toán nhận mà giữ nguyên giá trị`, path);
}

/** Băm nội dung chứng từ trên JSON chuẩn tắc (khoá sắp thứ tự, bỏ undefined) — dùng cho PV6. */
export const documentHash = (doc: unknown): string => bodyHash(doc);
