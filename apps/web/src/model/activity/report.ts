// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 07:07 PM Johnny Chu - Chu Hoàng Anh] P5-NK — MODEL màn Nhật ký hoạt động: hợp đồng API, thanh tỉ lệ, chữ thời lượng. ADAPT open-pos@104b3075:react/src/features/backoffice/activityLog.ts.
import type { KeyedCall } from '../http';

export type Band = 'none' | 'low' | 'mid' | 'high';
export interface ActivityDay { date: string; orders: number; events: number; first_at: string; last_at: string; minutes: number; hours_active: number }
export interface ActivityHour { hour: number; events: number; orders: number }
export interface ActivityBranch { branch: string; minutes: number; hours: number; events: number; mine: boolean }
export interface ActivityReport {
  branch: string; from: string; to: string; max_days: number; shift: { start: number; end: number }; band: Band;
  summary: { orders: number; events: number; last_order_at: string | null; peak_hour: number | null; minutes: number; hours: number; shift_covered: number; shift_total: number; shift_percent: number; by_hour: ActivityHour[]; by_day: ActivityDay[] };
  goal: { today: number; yesterday: number; remaining: number; reached: boolean; percent: number };
  board: ActivityBranch[]; unplaced: number;
  log: { total: number; counts: { action: string; label: string; count: number }[]; rows: { at: string; user: string; action: string; label: string; device: string; detail: string }[] };
}
export interface ActivityFilter { from?: string; to?: string; act?: string }
export const loadActivity = (call: KeyedCall, quay: string, f: ActivityFilter): Promise<ActivityReport> =>
  call('kiot.activity.report', { quay, ...(f.from ? { from: f.from } : {}), ...(f.to ? { to: f.to } : {}), ...(f.act ? { act: f.act } : {}) }, { timeoutMs: 20_000 }) as Promise<ActivityReport>;

/** "1h05", "45 phút", "—"; `minute` là chữ phút của ngôn ngữ đang dùng. */
export const minutesText = (m: number, minute: string): string => (m <= 0 ? '—' : m >= 60 ? `${Math.floor(m / 60)}h${String(m % 60).padStart(2, '0')}` : `${m} ${minute}`);
/** Phủ ca: từ 80% là tốt, từ 50% là vừa. */
export const coverTone = (percent: number): 'success' | 'warning' | 'danger' => (percent >= 80 ? 'success' : percent >= 50 ? 'warning' : 'danger');
/** Khung giờ 6h tới 23h; chiều cao theo thao tác của giờ đông nhất. */
export function hourBars(by: readonly ActivityHour[], first = 6, last = 23) {
  const hours = by.filter((h) => h.hour >= first && h.hour <= last), max = Math.max(1, ...hours.map((h) => h.events));
  return hours.map((h) => ({ ...h, events_pct: (h.events / max) * 100, orders_pct: (h.orders / max) * 100 }));
}
/** 15 dòng đầu, bấm xem đủ; chi nhánh mình nằm ngoài thì ghim cuối. */
export function boardView(board: readonly ActivityBranch[], all: boolean, limit = 15) {
  const rows = all ? [...board] : board.slice(0, limit), me = board.find((r) => r.mine), max = Math.max(1, board[0]?.minutes ?? 1);
  return { rows, pinned: me && !rows.includes(me) ? me : null, hidden: board.length - rows.length, pct: (m: number) => (m / max) * 100 };
}
