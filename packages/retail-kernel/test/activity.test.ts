// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer kernel
// [2026-12-27 07:04 PM Johnny Chu - Chu Hoàng Anh] P5-NK — số liệu nhật ký hoạt động. Luật ở open-pos@104b3075:includes/class-tgs-pos-activity-stats.php (session_minutes, activity_band, my_summary, today_goal); số kỳ vọng tính tay từ luật đó.
import { describe, expect, it } from 'vitest';
import { activityBand, activityBoard, dayGoal, daysBetween, placeActivity, sessionMinutes, summarizeActivity, vnDate, type ActivityEvent } from '../src/index.js';

const at = (vn: string) => Date.parse(`${vn}:00+07:00`) / 1000;
const ev = (vn: string, x: Partial<ActivityEvent> = {}): ActivityEvent => ({ at: at(vn), actor: 'a', branch: 'CN1', device: 'pc', order: false, ...x });

describe('P5-NK số liệu hoạt động', () => {
  it('phiên: nghỉ đúng 30 phút vẫn cùng phiên, quá 30 phút là phiên mới; phiên một thao tác tính 5 phút', () => {
    const t = at('2026-12-20T08:00');
    expect([[], [t], [t, t + 1800], [t, t + 1801], [t + 1200, t, t + 600]].map(sessionMinutes)).toEqual([0, 5, 30, 10, 20]);
  });
  it('ngày và giờ theo Việt Nam: 06:30 sáng không rơi về hôm trước', () => {
    expect([vnDate(at('2026-12-20T06:30')), vnDate(at('2026-12-20T23:59'))]).toEqual(['2026-12-20', '2026-12-20']);
    expect(daysBetween('2026-12-30', '2027-01-02')).toEqual(['2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02']);
  });
  it('tổng hợp: đơn, thao tác, giờ đông nhất theo đơn, phủ ca 7h tới 21h, từng ngày kể cả ngày trống', () => {
    const s = summarizeActivity([ev('2026-12-20T08:00', { order: true }), ev('2026-12-20T08:10', { order: true }), ev('2026-12-20T09:00'), ev('2026-12-20T09:01'), ev('2026-12-20T09:02'), ev('2026-12-20T22:30'), ev('2026-12-22T21:59', { order: true })], daysBetween('2026-12-20', '2026-12-22'));
    expect(s).toMatchObject({ orders: 3, events: 7, last_order_at: at('2026-12-22T21:59'), peak_hour: 8, minutes: 25, hours: 0.4, shift_covered: 3, shift_total: 15, shift_percent: 20 });
    expect(s.by_day).toEqual([{ date: '2026-12-20', orders: 2, events: 6, first_at: '08:00', last_at: '22:30', minutes: 20, hours_active: 3 }, { date: '2026-12-21', orders: 0, events: 0, first_at: '', last_at: '', minutes: 0, hours_active: 0 }, { date: '2026-12-22', orders: 1, events: 1, first_at: '21:59', last_at: '21:59', minutes: 5, hours_active: 1 }]);
    expect(summarizeActivity([ev('2026-12-20T08:00')], ['2026-12-20']).peak_hour).toBeNull();
  });
  it('mức tương tác theo vị trí giờ dùng trong nhóm đang hoạt động; chưa có thao tác thì chưa dùng', () => {
    const board = activityBoard(['A', 'B', 'C', 'D', 'E'].flatMap((b, i) => Array.from({ length: 5 - i }, (_, k) => ev(`2026-12-20T1${k}:00`, { branch: b }))));
    expect(board.map((r) => [r.branch, r.minutes, r.events])).toEqual([['A', 25, 5], ['B', 20, 4], ['C', 15, 3], ['D', 10, 2], ['E', 5, 1]]);
    expect(['A', 'B', 'C', 'D', 'E', 'Z'].map((b) => activityBand(board, b))).toEqual(['high', 'high', 'mid', 'mid', 'low', 'none']);
  });
  it('mục tiêu hôm nay bằng số đơn hôm qua', () => {
    expect(dayGoal(3, 4)).toEqual({ today: 3, yesterday: 4, remaining: 1, reached: false, percent: 75 });
    expect([dayGoal(9, 4), dayGoal(0, 0), dayGoal(2, 0)].map((g) => [g.remaining, g.reached, g.percent])).toEqual([[0, true, 100], [0, false, 0], [0, false, 100]]);
  });
  it('thao tác thiếu chi nhánh hoặc loại máy lấy theo thao tác gần nhất của cùng người trong 12 giờ', () => {
    const none = { branch: null, device: null };
    const r = placeActivity([ev('2026-12-20T08:00', { device: null }), ev('2026-12-20T08:05', none), ev('2026-12-20T17:00', { branch: 'CN2', device: 'tablet' }), ev('2026-12-20T16:00', none), ev('2026-12-22T08:00', none), ev('2026-12-20T08:05', { actor: 'b', ...none })]);
    expect(r.map((e) => [e.actor, e.branch, e.device])).toEqual([['a', 'CN1', 'tablet'], ['a', 'CN1', 'tablet'], ['a', 'CN2', 'tablet'], ['a', 'CN2', 'tablet'], ['a', null, null], ['b', null, null]]);
  });
});
