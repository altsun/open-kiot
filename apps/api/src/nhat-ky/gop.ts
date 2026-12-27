// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 09:28 PM Johnny Chu - Chu Hoàng Anh] P5-NK — cộng số liệu nhật ký nhiều ngày: đọc từng ngày, cộng xong thì bỏ, nên bộ nhớ không lớn theo khoảng ngày và máy chủ vẫn phục vụ việc khác giữa hai ngày. Bằng chứng thao tác chỉ ghi thêm, không sửa, nên ngày đã qua hẳn thì nhớ số cộng, lần sau khỏi đọc lại.
import type { ActionContext } from '@bizcity/platform/core/actions';
import { currentRequest } from '@bizcity/platform/core/request-context';
import { ACTIVITY, activityBoard, daysBetween, hourBuckets, placeActivity, vnDate, type HourBucket } from '@open-kiot/retail-kernel';
import { loadCounters, loadDay, type LoggedEvent } from './nap.js';

interface BranchDay { minutes: number; events: number; buckets: HourBucket[]; counts: Map<string, number> }
interface Day { sign: string; unplaced: number; branches: Map<string, BranchDay> }
const kept = new Map<string, Day>(), KEEP = 3_000;
export const forgetDays = (): void => kept.clear();
export const addDays = (d: string, n: number): string => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
const startOf = (d: string): number => Date.parse(`${d}T00:00:00+07:00`) / 1000, NEAR = ACTIVITY.deviceHours * 3600;

function sum(sign: string, list: readonly LoggedEvent[]): Day {
  const by = new Map<string, LoggedEvent[]>(), branches = new Map<string, BranchDay>();
  for (const e of list) if (e.branch !== null) { const l = by.get(e.branch); if (l) l.push(e); else by.set(e.branch, [e]); }
  for (const [branch, l] of by) {
    const counts = new Map<string, number>();
    for (const e of l) counts.set(e.action, (counts.get(e.action) ?? 0) + 1);
    branches.set(branch, { minutes: activityBoard(l)[0]!.minutes, events: l.length, buckets: hourBuckets(l), counts });
  }
  return { sign, unplaced: list.filter((e) => e.branch === null).length, branches };
}

export interface ActivityTotals { board: { branch: string; minutes: number; events: number }[]; buckets: HourBucket[]; minutes: Map<string, number>; counts: Map<string, number>; unplaced: number; rows: LoggedEvent[] }
/** Số liệu các thao tác ghi trong [from, to]; `rows` là tối đa `limit` dòng mới nhất của chi nhánh, lọc theo `act`. */
export async function activityTotals(ctx: Pick<ActionContext, 'data' | 'tenant'>, i: { branch: string; from: string; to: string; act?: string; limit: number }): Promise<ActivityTotals> {
  const c = await loadCounters(ctx), today = vnDate(Math.floor(Date.now() / 1000)), loaded = new Map<string, LoggedEvent[]>(), site = currentRequest()?.siteId ?? '';
  const read = async (d: string) => { let l = loaded.get(d); if (!l) { l = await loadDay(ctx, c, d); loaded.set(d, l); } return l; };
  const out: ActivityTotals = { board: [], buckets: [], minutes: new Map(), counts: new Map(), unplaced: 0, rows: [] }, board = new Map<string, { branch: string; minutes: number; events: number }>();
  const wanted = (d: Day) => { const n = d.branches.get(i.branch); return !n ? 0 : i.act ? n.counts.get(i.act) ?? 0 : n.events; };
  // Mới trước. Ngày trước `from` cũng xét: lô gửi sáng `from` có thể mang thao tác của tối hôm trước.
  for (const date of daysBetween(addDays(i.from, -1), i.to).reverse()) {
    // Ngày này phụ thuộc thao tác ghi từ hôm trước tới hai hôm sau (gần nhất trong 12 giờ, lô gửi muộn tới 24 giờ)
    const inside = addDays(date, -1) >= i.from && addDays(date, 2) <= i.to, closed = inside && addDays(date, 2) < today, key = `${site}|${ctx.tenant.id}|${date}`;
    for (const d of loaded.keys()) if (d > addDays(date, 2)) loaded.delete(d);
    let day = closed ? kept.get(key) : undefined;
    if (day?.sign !== c.sign) day = undefined;
    if (!day || (out.rows.length < i.limit && wanted(day) > 0)) {
      const t = startOf(date), near: LoggedEvent[] = [];
      for (const d of [-1, 0, 1, 2].map((n) => addDays(date, n))) if (d >= i.from && d <= i.to) for (const e of await read(d)) if (e.at >= t - NEAR && e.at < t + 86_400 + NEAR) near.push(e);
      // Cửa hàng chỉ có một chi nhánh thì mọi thao tác là của chi nhánh đó
      const list = (placeActivity(near) as LoggedEvent[]).filter((e) => e.at >= t && e.at < t + 86_400).map((e) => (e.branch === null && c.only !== null ? { ...e, branch: c.only } : e));
      day = sum(c.sign, list);
      if (closed) { if (kept.size >= KEEP) kept.delete(kept.keys().next().value!); kept.set(key, day); }
      if (out.rows.length < i.limit) out.rows.push(...list.filter((e) => e.branch === i.branch && (!i.act || e.action === i.act)).reverse().sort((a, b) => b.at - a.at || Number(BigInt(b.id) - BigInt(a.id))).slice(0, i.limit - out.rows.length));
    }
    out.unplaced += day.unplaced;
    for (const [branch, d] of day.branches) { const x = board.get(branch) ?? { branch, minutes: 0, events: 0 }; x.minutes += d.minutes; x.events += d.events; board.set(branch, x); }
    const mine = day.branches.get(i.branch);
    if (!mine) continue;
    out.buckets.push(...mine.buckets); out.minutes.set(date, mine.minutes);
    for (const [action, n] of mine.counts) out.counts.set(action, (out.counts.get(action) ?? 0) + n);
  }
  out.board = [...board.values()];
  return out;
}
