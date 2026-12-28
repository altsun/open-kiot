// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 05:58 PM Johnny Chu - Chu Hoàng Anh] L2-ONLINE-TAB — CONTROLLER số việc của đơn online, một bản chung cho tab ghim và màn Đơn online, nên một phản hồi của khách chỉ báo một lần dù nơi nào hỏi máy chủ.
import type { Counts } from '../../model/online/api';

export type OnlineSeen = Pick<Counts, 'todo' | 'feedback'> & { quay: string };
let now: OnlineSeen | null = null;
const listeners = new Set<() => void>();
export const onlineCounts = {
  now: () => now,
  subscribe: (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; },
  /** Trả số đơn khách VỪA phản hồi thêm so với lần hỏi trước ở cùng quầy; lần hỏi đầu là 0. */
  put(quay: string, c: Pick<Counts, 'todo' | 'feedback'>): number {
    const more = now?.quay === quay ? Math.max(0, c.feedback - now.feedback) : 0;
    if (now?.quay !== quay || now.todo !== c.todo || now.feedback !== c.feedback) { now = { quay, todo: c.todo, feedback: c.feedback }; for (const l of listeners) l(); }
    return more;
  },
  clear() { if (now) { now = null; for (const l of listeners) l(); } },
};

/** Tiếng "ting" ngắn; trình duyệt chưa cho phát tiếng thì im, màn vẫn có dấu đỏ. */
export function chime() {
  try {
    const ctx = new AudioContext(), osc = ctx.createOscillator(), gain = ctx.createGain(), t = ctx.currentTime;
    osc.frequency.value = 1320; gain.gain.setValueAtTime(0.25, t); gain.gain.exponentialRampToValueAtTime(0.001, t + 0.6);
    osc.connect(gain).connect(ctx.destination); osc.start(t); osc.stop(t + 0.6); osc.onended = () => void ctx.close();
  } catch { /* nuot-loi: không có loa hoặc chưa được phép */ }
}
