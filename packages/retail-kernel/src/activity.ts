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
let day = -1, dayText = ''; // thao tác liền nhau thường cùng ngày: khỏi dựng lại chữ
export const vnDate = (at: number): string => { const d = Math.floor((at + VN) / 86_400); if (d !== day) { day = d; dayText = local(at).slice(0, 10); } return dayText; };
const hourOf = (at: number) => Math.floor((at + VN) / 3600) % 24;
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

// [2026-12-27 09:17 PM Johnny Chu - Chu Hoàng Anh] P5-NK — số liệu tính từ phần đã gộp theo ngày và giờ: cộng nhiều ngày lại mà không phải giữ từng thao tác
/** Một giờ của một ngày: at là giây; last_order = 0 khi không có đơn. */
export interface HourBucket { date: string; hour: number; events: number; orders: number; first: number; last: number; last_order: number }
export function summarizeBuckets(buckets: readonly HourBucket[], minutesOf: ReadonlyMap<string, number>, days: readonly string[]) {
  const by_hour = Array.from({ length: 24 }, (_, hour) => ({ hour, events: 0, orders: 0 })), by = new Map<string, HourBucket[]>();
  let last = 0, orders = 0, events = 0;
  for (const b of buckets) {
    const h = by_hour[b.hour]!, l = by.get(b.date);
    h.events += b.events; h.orders += b.orders; events += b.events; orders += b.orders; last = Math.max(last, b.last_order);
    if (l) l.push(b); else by.set(b.date, [b]);
  }
  const by_day = days.map((date): DayActivity => {
    const l = by.get(date) ?? [], sum = (k: 'events' | 'orders') => l.reduce((t, x) => t + x[k], 0);
    return { date, orders: sum('orders'), events: sum('events'), first_at: l.length ? clock(Math.min(...l.map((x) => x.first))) : '', last_at: l.length ? clock(Math.max(...l.map((x) => x.last))) : '', minutes: minutesOf.get(date) ?? 0, hours_active: l.length };
  });
  const peak = by_hour.reduce((x, y) => (y.orders > x.orders ? y : x)), minutes = by_day.reduce((t, d) => t + d.minutes, 0);
  const total = ACTIVITY.shiftEnd - ACTIVITY.shiftStart + 1, covered = by_hour.filter((h) => h.hour >= ACTIVITY.shiftStart && h.hour <= ACTIVITY.shiftEnd && h.events > 0).length;
  return { orders, events, last_order_at: last || null, peak_hour: peak.orders > 0 ? peak.hour : null, minutes, hours: ratio(minutes, 6) / 10,
    shift_covered: covered, shift_total: total, shift_percent: ratio(covered * 100, total), by_hour, by_day };
}
export function hourBuckets(events: readonly Pick<ActivityEvent, 'at' | 'order'>[]): HourBucket[] {
  const by = new Map<string, HourBucket>();
  for (const e of events) {
    const date = vnDate(e.at), hour = hourOf(e.at), key = `${date} ${hour}`, b = by.get(key);
    if (!b) { by.set(key, { date, hour, events: 1, orders: e.order ? 1 : 0, first: e.at, last: e.at, last_order: e.order ? e.at : 0 }); continue; }
    b.events++; b.first = Math.min(b.first, e.at); b.last = Math.max(b.last, e.at);
    if (e.order) { b.orders++; b.last_order = Math.max(b.last_order, e.at); }
  }
  return [...by.values()];
}
export const summarizeActivity = (events: readonly Pick<ActivityEvent, 'at' | 'order'>[], days: readonly string[]) =>
  summarizeBuckets(hourBuckets(events), new Map([...minutesByDay(events)].map(([d, t]) => [d, sessionMinutes(t)])), days);

export interface BranchActivity { branch: string; minutes: number; hours: number; events: number }
/** Bảng các chi nhánh: chỉ giờ dùng và lượt thao tác, không có số đơn vì đông hay vắng khách là chuyện của địa bàn. */
export const rankBranches = (rows: readonly Pick<BranchActivity, 'branch' | 'minutes' | 'events'>[]): BranchActivity[] =>
  rows.map((r) => ({ branch: r.branch, minutes: r.minutes, hours: ratio(r.minutes, 6) / 10, events: r.events })).sort((a, b) => b.minutes - a.minutes || b.events - a.events || (a.branch < b.branch ? -1 : 1));
export function activityBoard(events: readonly Pick<ActivityEvent, 'at' | 'branch'>[]): BranchActivity[] {
  const by = new Map<string, Pick<ActivityEvent, 'at'>[]>();
  for (const e of events) if (e.branch !== null) { const l = by.get(e.branch); if (l) l.push(e); else by.set(e.branch, [e]); }
  return rankBranches([...by].map(([branch, list]) => ({ branch, minutes: [...minutesByDay(list).values()].reduce((t, m) => t + sessionMinutes(m), 0), events: list.length })));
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
