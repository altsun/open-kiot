// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 04:38 PM Johnny Chu - Chu Hoàng Anh] L2-MAN-TIEN — MODEL thuần: một ý định ghi tiền (thu nợ, sửa hình thức) = một khoá + đúng nội dung đã gửi, giữ cho tới khi biết chắc máy chủ đã ghi hay chưa. Luật "chắc chưa ghi" dùng chung với màn bán: classify ở model/sale/attempt.ts.
import { KEY_SAFE_MS, classify } from '../sale/attempt';

export interface Intent<B> { key: string; body: B; startedAt: number; /** Số lần đã rời máy, tính cả lần đang gửi. */ sends: number }

export const newIntent = <B>(body: B, env: { now: number; id: () => string }): Intent<B> => ({ key: env.id(), body, startedAt: env.now, sends: 0 });
export const countSend = <B>(i: Intent<B>): Intent<B> => ({ ...i, sends: i.sends + 1 });

/** Đọc lại từ máy: ý định còn gửi lại được, hoặc đã quá hạn giữ khoá của máy chủ (gửi lại sẽ thành khoản mới). */
export function reviveIntent<B>(raw: unknown, now: number): { intent: Intent<B> | null; expired: boolean } {
  const i = raw as Intent<B> | null | undefined;
  if (!i || typeof i.key !== 'string' || typeof i.startedAt !== 'number' || typeof i.sends !== 'number') return { intent: null, expired: false };
  return now - i.startedAt >= KEY_SAFE_MS ? { intent: null, expired: true } : { intent: i, expired: false };
}

/** Lỗi này có chứng minh máy chủ chưa ghi gì với khoá đang giữ không. */
export const provesNothingSaved = (error: unknown, i: Intent<unknown>): boolean => classify(error, i.sends) === 'rejected';
