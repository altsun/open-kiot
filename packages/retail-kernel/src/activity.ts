// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer kernel
// [2026-12-27 07:02 PM Johnny Chu - Chu Hoàng Anh] P5-NK — số liệu nhật ký hoạt động của cửa hàng: giờ dùng, phủ ca, mức tương tác, mục tiêu ngày. PORT open-pos@104b3075:includes/class-tgs-pos-activity-stats.php (session_minutes, my_summary, activity_band, today_goal). Mọi mốc là giây; ngày và giờ theo Việt Nam.
import { divRound } from './decimal.js';
export const ACTIVITY = { gapMinutes: 30, graceMinutes: 5, shiftStart: 7, shiftEnd: 21, maxDays: 31, deviceHours: 12 } as const;
export type Device = 'mobile' | 'tablet' | 'pc';
export interface ActivityEvent { at: number; actor: string; branch: string | null; device: Device | null; order: boolean }
export interface DayActivity { date: string; orders: number; events: number; first_at: string; last_at: string; minutes: number; hours_active: number }

const ratio = (n: number, d: number) => Number(divRound(BigInt(Math.trunc(n)), BigInt(d)));
const VN = 7 * 3600;
const local = (at: number) => new Date((at + VN) * 1000).toISOString();
export const vnDate = (at: number): string => local(at).slice(0, 10);
const hourOf = (at: number) => Number(local(at).slice(11, 13));
const clock = (at: number) => local(at).slice(11, 16);

/** Gom thao tác thành phiên: nghỉ quá 30 phút là phiên mới, mỗi phiên tính ít nhất 5 phút. */
export function sessionMinutes(marks: readonly number[]): number {
  const t = [...marks].sort((a, b) => a - b);
  if (!t.length) return 0;
  const length = (a: number, b: number) => Math.max(ACTIVITY.graceMinutes, ratio(b - a, 60));
  let sum = 0, start = t[0]!, last = start;
  for (const x of t) {
    if (x - last > ACTIVITY.gapMinutes * 60) { sum += length(start, last); start = x; }
    last = x;
  }
  return sum + length(start, last);
}

/** Dãy ngày từ `from` tới `to` (YYYY-MM-DD). */
export function daysBetween(from: string, to: string): string[] {
  const out: string[] = [];
  for (let d = Date.parse(`${from}T00:00:00Z`), end = Date.parse(`${to}T00:00:00Z`); d <= end; d += 86_400_000) out.push(new Date(d).toISOString().slice(0, 10));
  return out;
}

const minutesByDay = (events: readonly Pick<ActivityEvent, 'at'>[]) => {
  const days = new Map<string, number[]>();
  for (const e of events) { const d = vnDate(e.at), l = days.get(d); if (l) l.push(e.at); else days.set(d, [e.at]); }
  return days;
};

export function summarizeActivity(events: readonly Pick<ActivityEvent, 'at' | 'order'>[], days: readonly string[]) {
  const by_hour = Array.from({ length: 24 }, (_, hour) => ({ hour, events: 0, orders: 0 })), marks = minutesByDay(events), orders = new Map<string, number>();
  let last = 0, count = 0;
  for (const e of events) {
    const h = by_hour[hourOf(e.at)]!;
    h.events++;
    if (e.order) { h.orders++; count++; last = Math.max(last, e.at); orders.set(vnDate(e.at), (orders.get(vnDate(e.at)) ?? 0) + 1); }
  }
  const by_day = days.map((date): DayActivity => {
    const t = (marks.get(date) ?? []).sort((a, b) => a - b);
    return { date, orders: orders.get(date) ?? 0, events: t.length, first_at: t.length ? clock(t[0]!) : '', last_at: t.length ? clock(t.at(-1)!) : '', minutes: sessionMinutes(t), hours_active: new Set(t.map(hourOf)).size };
  });
  const peak = by_hour.reduce((a, b) => (b.orders > a.orders ? b : a)), minutes = by_day.reduce((t, d) => t + d.minutes, 0);
  const total = ACTIVITY.shiftEnd - ACTIVITY.shiftStart + 1, covered = by_hour.filter((h) => h.hour >= ACTIVITY.shiftStart && h.hour <= ACTIVITY.shiftEnd && h.events > 0).length;
  return { orders: count, events: events.length, last_order_at: last || null, peak_hour: peak.orders > 0 ? peak.hour : null, minutes, hours: ratio(minutes, 6) / 10,
    shift_covered: covered, shift_total: total, shift_percent: ratio(covered * 100, total), by_hour, by_day };
}

export interface BranchActivity { branch: string; minutes: number; hours: number; events: number }
/** Bảng các chi nhánh: chỉ giờ dùng và lượt thao tác, không có số đơn vì đông hay vắng khách là chuyện của địa bàn. */
export function activityBoard(events: readonly Pick<ActivityEvent, 'at' | 'branch'>[]): BranchActivity[] {
  const by = new Map<string, Pick<ActivityEvent, 'at'>[]>();
  for (const e of events) if (e.branch !== null) { const l = by.get(e.branch); if (l) l.push(e); else by.set(e.branch, [e]); }
  return [...by].map(([branch, list]) => {
    const minutes = [...minutesByDay(list).values()].reduce((t, m) => t + sessionMinutes(m), 0);
    return { branch, minutes, hours: ratio(minutes, 6) / 10, events: list.length };
  }).sort((a, b) => b.minutes - a.minutes || b.events - a.events || (a.branch < b.branch ? -1 : 1));
}
export type ActivityBand = 'none' | 'low' | 'mid' | 'high';
/** Theo vị trí trong nhóm đang hoạt động: một phần tư đầu là rất tích cực, tới 60% là đều đặn, còn lại là còn ít. */
export function activityBand(board: readonly BranchActivity[], branch: string): ActivityBand {
  const me = board.find((r) => r.branch === branch);
  if (!me || me.minutes === 0) return 'none';
  const place = board.filter((r) => r.minutes > me.minutes).length / board.length;
  return place <= 0.25 ? 'high' : place <= 0.6 ? 'mid' : 'low';
}
/** Mục tiêu hôm nay là số đơn của hôm qua. */
export function dayGoal(today: number, yesterday: number) {
  return { today, yesterday, remaining: Math.max(0, yesterday - today), reached: yesterday > 0 && today >= yesterday, percent: yesterday > 0 ? Math.min(100, ratio(today * 100, yesterday)) : today > 0 ? 100 : 0 };
}

/** Thao tác ghi không mang chi nhánh hay loại máy thì lấy theo thao tác gần nhất của cùng người có mang, cách không quá 12 giờ. */
export function placeActivity(events: readonly ActivityEvent[]): ActivityEvent[] {
  const fill = (list: ActivityEvent[], key: 'branch' | 'device') => {
    const known = list.filter((e) => e[key] !== null), out = new Map<ActivityEvent, ActivityEvent>();
    let i = 0;
    for (const e of list) {
      if (e[key] !== null || !known.length) continue;
      while (i + 1 < known.length && Math.abs(known[i + 1]!.at - e.at) <= Math.abs(known[i]!.at - e.at)) i++;
      if (Math.abs(known[i]!.at - e.at) <= ACTIVITY.deviceHours * 3600) out.set(e, known[i]!);
    }
    for (const [e, k] of out) (e[key] as unknown) = k[key];
  };
  const by = new Map<string, ActivityEvent[]>(), all = events.map((e) => ({ ...e }));
  for (const e of all) { const l = by.get(e.actor); if (l) l.push(e); else by.set(e.actor, [e]); }
  for (const l of by.values()) { l.sort((a, b) => a.at - b.at); fill(l, 'branch'); fill(l, 'device'); }
  return all;
}
