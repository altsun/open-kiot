// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 07:09 PM Johnny Chu - Chu Hoàng Anh] P5-NK — ghi việc chỉ xem theo lô và số liệu vẽ màn Nhật ký hoạt động (open-pos@104b3075:react/src/features/backoffice/backoffice.test.ts, assets/js/pos-activity-beacon.js).
import { describe, expect, it } from 'vitest';
import { boardView, coverTone, hourBars, minutesText, type ActivityBranch } from '../src/model/activity/report';
import { createTracker, type Expelled, deviceOf, IDLE_MS, REPEAT_MS, SETTLE_MS } from '../src/model/activity/tracker';

/** Đồng hồ giả: chạy tới đâu thì việc hẹn tới đó mới chạy. */
function setup(fail = false, kept: { x: Expelled | null } = { x: null }) {
  let now = 1_000_000;
  const jobs = new Set<{ at: number; f: () => void }>(), sent: { quay?: string; device: string; events: { type: string; ago: number; ref?: string }[] }[] = [];
  const tr = createTracker({ device: () => 'pc', now: () => now, later: (f, ms) => { const j = { at: now + ms, f }; jobs.add(j); return () => jobs.delete(j); }, expelled: { get: () => kept.x, set: (x) => { kept.x = x; } } });
  const call = tr.watch(async (id, input) => { if (id === 'kiot.activity.track') { sent.push(input as never); if (fail) throw new Error('mất mạng'); } if (id === 'hong') throw new Error('hỏng'); return id; });
  const run = (ms: number) => { const end = now + ms; for (;;) { const j = [...jobs].filter((x) => x.at <= end).sort((a, b) => a.at - b.at)[0]; if (!j) break; jobs.delete(j); now = j.at; j.f(); } now = end; };
  return { tr, call, run, sent, types: () => sent.flatMap((s) => s.events.map((e) => e.type)) };
}

describe('P5-NK ghi việc chỉ xem', () => {
  it('một mạch gõ là một lần tìm; gửi một lô lúc rảnh, kèm quầy và số giây đã qua', async () => {
    const s = setup();
    for (const q of ['b', 'bi', 'bim']) { await s.call('kiot.sale.search-items', { quay: 'Q1', q }); s.run(200); }
    await s.call('kiot.customer.search', { quay: 'Q1', q: '09' });
    s.run(SETTLE_MS); expect(s.sent).toEqual([]);
    s.run(IDLE_MS + 10);
    expect(s.sent).toHaveLength(1);
    expect(s.sent[0]).toMatchObject({ quay: 'Q1', device: 'pc' });
    expect(s.types()).toEqual(['app_open', 'product_search', 'customer_search']);
    expect(s.sent[0]!.events[0]!.ago).toBeGreaterThan(s.sent[0]!.events[2]!.ago);
  });
  it('hỏi lại liên tục cùng một đơn chỉ tính một lần; quá một phút không hỏi thì tính lại', async () => {
    const s = setup(), open = () => s.call('kiot.sale.get', { sale_id: 'kiot.sale:1' });
    for (let i = 0; i < 30; i++) { await open(); s.run(3000); }
    s.run(REPEAT_MS + 1); await open(); await s.call('kiot.sale.get', { sale_id: 'kiot.sale:2' }); s.tr.flush();
    expect(s.sent.flatMap((x) => x.events).filter((e) => e.type === 'order_reopen').map((e) => e.ref)).toEqual(['kiot.sale:1', 'kiot.sale:1', 'kiot.sale:2']);
  });
  it('mở Tổng quan là một dòng xem tổng quan, kỳ so sánh tải kèm không tính thêm', async () => {
    const s = setup();
    await s.call('kiot.report.overview', { from: '2026-12-28', to: '2026-12-28' }); await s.call('kiot.report.overview', { from: '2026-11-28', to: '2026-11-28' }); s.tr.flush();
    expect(s.types()).toEqual(['app_open', 'overview_view']);
  });
  it('lệnh ghi và lời gọi hỏng không ghi thêm; gửi nhật ký hỏng thì việc của quầy vẫn chạy', async () => {
    const s = setup(true);
    await expect(s.call('hong', {})).rejects.toThrow('hỏng');
    expect(await s.call('kiot.sale.confirm', { quay: 'Q1' })).toBe('kiot.sale.confirm');
    s.run(IDLE_MS); await Promise.resolve();
    expect(s.types()).toEqual(['app_open']);
    expect(await s.call('kiot.sale.list', { quay: 'Q1' })).toBe('kiot.sale.list');
  });
  it('bị đẩy ra: giữ lý do đầu tiên, không gửi khi chưa đăng nhập lại; tải lại trang rồi đăng nhập thì gửi đúng một lần, đúng giờ và đúng quầy; quá một ngày thì bỏ', async () => {
    const kept: { x: Expelled | null } = { x: null }, a = setup(false, kept);
    await a.call('kiot.sale.list', { quay: 'Q1' }); a.run(IDLE_MS);
    a.tr.push('order_print');
    a.tr.expelled('AUTH_REFRESH_REUSED', 'kiot.sale.get'); a.tr.expelled('AUTH_SESSION_REVOKED', 'kiot.sale.list');
    a.run(60_000);
    expect(a.sent).toHaveLength(1);
    const b = setup(false, kept); b.run(90_000); // trang mới, cùng gốc giờ
    await b.call('kiot.sale.mine', {}); b.run(IDLE_MS);
    await b.call('kiot.sale.mine', {}); b.tr.flush();
    expect(b.sent.flatMap((s) => s.events).filter((e) => e.type === 'signed_out')).toEqual([{ type: 'signed_out', ago: 90, ref: 'AUTH_REFRESH_REUSED kiot.sale.get' }]);
    expect([b.sent[0]!.quay, kept.x]).toEqual(['Q1', null]);
    const c = setup(false, { x: { at: 1_000_000 - 90_000_000, ref: 'NETWORK', quay: 'Q1' } });
    await c.call('kiot.sale.mine', {}); c.tr.flush();
    expect(c.types()).toEqual(['app_open']);
  });
  it('khổ màn', () => { expect([390, 820, 1366].map(deviceOf)).toEqual(['mobile', 'tablet', 'pc']); });
});

describe('P5-NK số liệu vẽ màn', () => {
  it('thời lượng, màu phủ ca, cột khung giờ 6h tới 23h', () => {
    expect([0, 45, 60, 65].map((m) => minutesText(m, 'phút'))).toEqual(['—', '45 phút', '1h00', '1h05']);
    expect([80, 79, 50, 49].map(coverTone)).toEqual(['success', 'warning', 'warning', 'danger']);
    const bars = hourBars(Array.from({ length: 24 }, (_, hour) => ({ hour, events: hour === 9 ? 10 : hour === 10 ? 5 : 0, orders: hour === 9 ? 4 : 0 })));
    expect([bars.length, bars[0]!.hour, bars.at(-1)!.hour, bars[3], bars[4]!.events_pct]).toEqual([18, 6, 23, { hour: 9, events: 10, orders: 4, events_pct: 100, orders_pct: 40 }, 50]);
  });
  it('bảng chi nhánh: 15 dòng đầu, chi nhánh mình nằm ngoài thì ghim; bấm xem đủ thì hết ghim', () => {
    const board: ActivityBranch[] = Array.from({ length: 20 }, (_, i) => ({ branch: `CN${i}`, minutes: 200 - i, hours: 3, events: 9, mine: i === 18 })), cut = boardView(board, false), all = boardView(board, true);
    expect([cut.rows.length, cut.hidden, cut.pinned?.branch, cut.pct(100)]).toEqual([15, 5, 'CN18', 50]);
    expect([all.rows.length, all.hidden, all.pinned]).toEqual([20, 0, null]);
  });
});
