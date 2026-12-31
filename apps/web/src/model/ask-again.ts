// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-31 07:12 PM Johnny Chu - Chu Hoàng Anh] MM-7 — MODEL thuần: hỏi lại khi máy chủ không trả lời. Chỉ dùng cho lần gọi chỉ đọc; lần gọi có ghi phải giữ khoá (attempt.ts).
import type { ServerError } from './sale/attempt';

/** Máy chủ không trả lời được, khác với trả lời là không. */
export function noAnswer(e: unknown): boolean {
  const s = ((e ?? {}) as ServerError).status ?? 0;
  return s < 400 || s >= 500 || s === 408;
}
const pause = (ms: number) => new Promise<void>((r) => { setTimeout(r, ms); });
/** Số lần chờ cũng là số lần hỏi lại. Máy chủ đã trả lời là không thì ném ngay. */
export async function askAgain<T>(ask: () => Promise<T>, waits: readonly number[] = [500, 1500], wait: (ms: number) => Promise<void> = pause): Promise<T> {
  for (let n = 0; ; n++) {
    try { return await ask(); } catch (e) {
      const ms = waits[n];
      if (ms === undefined || !noAnswer(e)) throw e;
      await wait(ms);
    }
  }
}
