// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 07:02 PM Johnny Chu - Chu Hoàng Anh] P5-NK — ghi việc chỉ xem của máy bán và báo cáo nhật ký hoạt động của chi nhánh.
import { z } from 'zod';
import { defineAction } from '@bizcity/platform/core/actions';
import { Errors } from '@bizcity/platform/core/errors';
import { ACTIVITY, activityBand, activityBoard, dayGoal, daysBetween, summarizeActivity, vnDate } from '@open-kiot/retail-kernel';
import { loadQuay, quayBranch, type Tx } from '../ban-hang/nap.js';
import { describe, labelOf, loadActivity, TRACK_ID, TRACKED, type Tracked } from './nap.js';

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/), int = z.number().int(), LIMIT = 200;

export const activityTrackAction = defineAction({
  id: TRACK_ID, title: 'Ghi nhật ký thao tác xem ở máy bán', permission: 'kiot:ban-hang-xem', effect: 'write', idempotency: 'required', sideEffects: ['analysis'],
  input: z.object({ quay: z.string().max(20).optional(), device: z.enum(['pc', 'tablet', 'mobile']),
    events: z.array(z.object({ type: z.enum(Object.keys(TRACKED) as [Tracked, ...Tracked[]]), ago: int.min(0).max(86_400).describe('số giây trước lúc gửi'), ref: z.string().max(60).optional() })).min(1).max(50) }),
  output: z.object({ saved: int }), expose: { http: { method: 'POST', path: '/api/v1/kiot/nhat-ky' }, mcp: false, ai: 'deny' },
  evidence: { objectType: 'kiot.activity', objectId: (i) => i.quay || 'chung' },
  handler: async (_ctx, i) => ({ saved: i.events.length }), // bằng chứng của lõi giữ nguyên lô này, không cần bảng riêng
});

const hour = z.object({ hour: int, events: int, orders: int });
const days = z.object({ date: day, orders: int, events: int, first_at: z.string(), last_at: z.string(), minutes: int, hours_active: int });
const shop = z.object({ branch: z.string(), minutes: int, hours: z.number(), events: int, mine: z.boolean() });
export const activityReportAction = defineAction({
  id: 'kiot.activity.report', title: 'Xem nhật ký hoạt động của chi nhánh', permission: 'kiot:ban-hang-xem', effect: 'read', idempotency: 'natural',
  input: z.object({ quay: z.string().regex(/^[A-Z0-9_.-]{1,20}$/).describe('quầy đang đứng; số liệu là của cả chi nhánh'), from: day.optional(), to: day.optional(), act: z.string().max(80).optional() }),
  output: z.object({ branch: z.string(), from: day, to: day, max_days: int, shift: z.object({ start: int, end: int }), band: z.enum(['none', 'low', 'mid', 'high']),
    summary: z.object({ orders: int, events: int, last_order_at: z.string().nullable(), peak_hour: int.nullable(), minutes: int, hours: z.number(), shift_covered: int, shift_total: int, shift_percent: int, by_hour: z.array(hour), by_day: z.array(days) }),
    goal: z.object({ today: int, yesterday: int, remaining: int, reached: z.boolean(), percent: int }),
    board: z.array(shop), unplaced: int.describe('thao tác không biết thuộc chi nhánh nào'),
    log: z.object({ total: int, counts: z.array(z.object({ action: z.string(), label: z.string(), count: int })), rows: z.array(z.object({ at: z.string(), user: z.string(), action: z.string(), label: z.string(), device: z.string(), detail: z.string() })) }) }),
  expose: { http: { method: 'GET', path: '/api/v1/kiot/nhat-ky' }, mcp: false, ai: 'read' }, branchOf: async (ctx, i) => (await quayBranch(ctx.data.tx as unknown as Tx, ctx.tenant.id, i.quay)) || null,
  async handler(ctx, i) {
    const branch = (await loadQuay(ctx.data.tx as unknown as Tx, ctx.tenant.id, i.quay)).chiNhanh;
    const now = Math.floor(Date.now() / 1000), today = vnDate(now), yesterday = vnDate(now - 86_400), to = i.to ?? today, back = shift(to, 1 - ACTIVITY.maxDays);
    if (i.from && i.from > to) throw Errors.validation('Ngày đầu phải trước ngày cuối', { code: 'DATE_RANGE' });
    const from = i.from && i.from > back ? i.from : back; // mỗi lần xem tối đa 31 ngày, giữ các ngày gần nhất
    const all = await loadActivity(ctx, from, to), mine = all.filter((e) => e.branch === branch), board = activityBoard(all), s = summarizeActivity(mine, daysBetween(from, to));
    const two = (from <= yesterday && to >= today ? mine : (await loadActivity(ctx, yesterday, today)).filter((e) => e.branch === branch)).filter((e) => e.order), orders = (d: string) => two.filter((e) => vnDate(e.at) === d).length;
    const counts = new Map<string, number>(); for (const e of mine) counts.set(e.action, (counts.get(e.action) ?? 0) + 1);
    const picked = mine.filter((e) => !i.act || e.action === i.act).sort((a, b) => b.at - a.at || (BigInt(b.id) > BigInt(a.id) ? 1 : -1));
    return { branch, from, to, max_days: ACTIVITY.maxDays, shift: { start: ACTIVITY.shiftStart, end: ACTIVITY.shiftEnd }, band: activityBand(board, branch),
      summary: { ...s, last_order_at: s.last_order_at === null ? null : new Date(s.last_order_at * 1000).toISOString(), by_day: s.by_day.reverse() }, goal: dayGoal(orders(today), orders(yesterday)),
      board: board.map((r) => ({ ...r, mine: r.branch === branch })), unplaced: all.filter((e) => e.branch === null).length,
      log: { total: picked.length, counts: [...counts].sort((a, b) => b[1] - a[1]).map(([action, count]) => ({ action, label: labelOf(action), count })), rows: await describe(ctx, picked.slice(0, LIMIT)) } };
  },
});
const shift = (d: string, n: number): string => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
