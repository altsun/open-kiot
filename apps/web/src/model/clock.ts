// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 01:57 AM Johnny Chu - Chu Hoàng Anh] L1-LECH-GIO — MODEL: độ lệch giữa giờ máy chủ và giờ máy bán, đo bằng header Date của mỗi trả lời. ADAPT open-pos@104b3075:react/src/core/clockSkew.ts.
//   Hạn mã QR do máy chủ đặt: máy bán lệch giờ mà đếm theo giờ của mình thì báo hết hạn sai.

/** Lệch quá một phút thì cảnh báo. */
export const SKEW_WARN_MS = 60_000;
/** Trả lời đi lâu hơn mức này (mạng treo, máy vừa ngủ dậy) thì không biết máy chủ trả lời lúc nào, không lấy làm mốc. */
const MAX_WAIT_MS = 10_000;

/** Giờ máy chủ − giờ máy bán, tính bằng ms; lúc máy chủ trả lời coi như giữa lúc gửi và lúc nhận. Không đọc được thì null. */
export function measureSkew(serverTime: string | null | undefined, sentAt: number, receivedAt: number): number | null {
  const server = serverTime ? Date.parse(serverTime) : NaN, wait = receivedAt - sentAt;
  return Number.isFinite(server) && wait >= 0 && wait <= MAX_WAIT_MS ? Math.round(server - (sentAt + wait / 2)) : null;
}
export const skewWarns = (skew: number): boolean => Math.abs(skew) > SKEW_WARN_MS;
export const skewMinutes = (skew: number): number => Math.max(1, Math.round(Math.abs(skew) / 60_000));

let skew = 0;
const watchers = new Set<() => void>();
export const clockSkew = (): number => skew;
export const watchClock = (f: () => void) => { watchers.add(f); return () => { watchers.delete(f); }; };
/** Header Date chỉ chính xác tới giây: đổi dưới 2 giây là nhiễu, giữ số cũ để màn không vẽ lại mỗi lần gọi. */
export function noteServerTime(serverTime: string | null | undefined, sentAt: number, receivedAt: number): void {
  const v = measureSkew(serverTime, sentAt, receivedAt);
  if (v === null || Math.abs(v - skew) < 2_000) return;
  skew = v;
  for (const f of [...watchers]) f();
}
