// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 10:21 PM Johnny Chu - Chu Hoàng Anh] L1-MAT-MANG-1 — MODEL thuần: chế độ bán dự phòng. ADAPT open-pos@104b3075:react/src/features/fallback/store.ts (FAIL_LIMIT, noteFailure, noteSuccess, setActive).
/** Lỗi chưa rõ liên tiếp chừng này lần thì tự bật. */
export const FAIL_LIMIT = 3;
/** `allowed`: công tắc của cửa hàng, mặc định tắt. */
export interface Mode { allowed: boolean; active: boolean; manual: boolean; failures: number }
export const startMode: Mode = { allowed: false, active: false, manual: false, failures: 0 };

/** Tắt công tắc thì thôi bán dự phòng ngay; đơn đã lập vẫn được gửi bù (queue.ts không hỏi công tắc). */
export const setAllowed = (m: Mode, allowed: boolean): Mode => (allowed ? { ...m, allowed } : { ...startMode });

export function noteFailure(m: Mode): Mode {
  const failures = m.failures + 1;
  return { ...m, failures, active: m.allowed && (m.active || failures >= FAIL_LIMIT) };
}

/** Máy chủ vừa trả lời. Còn đơn chưa gửi thì giữ dự phòng tới khi gửi xong; bật tay thì chỉ tắt bằng tay. `waiting` không tính đơn máy chủ đã từ chối. */
export const noteSuccess = (m: Mode, waiting: number): Mode => ({ ...m, failures: 0, active: m.active && (m.manual || waiting > 0) });

/** Thu ngân chuyển một đơn đang treo sang bán dự phòng: bật như tự bật, có mạng lại thì tự tắt. */
export const trip = (m: Mode): Mode => (m.allowed && !m.active ? { ...m, active: true, failures: FAIL_LIMIT } : m);
export const turnOn = (m: Mode): Mode => (m.allowed ? { ...m, active: true, manual: true, failures: 0 } : m);
/** Còn đơn chưa gửi thì chưa tắt được. */
export const turnOff = (m: Mode, waiting: number): Mode => (waiting > 0 ? m : { ...m, active: false, manual: false, failures: 0 });

/** Mở lại màn mà hàng đợi còn đơn: vào thẳng dự phòng. */
export const resume = (m: Mode, waiting: number): Mode => (m.allowed && waiting > 0 ? { ...m, active: true } : m);

/** Tự bật, không còn đơn chờ: cần thử nối lại máy chủ để biết lúc tắt. */
export const shouldProbe = (m: Mode, waiting: number): boolean => m.active && !m.manual && waiting === 0;
export const PROBE_MS = 15_000;
export const REPLAY_MS = 20_000;
