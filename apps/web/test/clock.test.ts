// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 01:57 AM Johnny Chu - Chu Hoàng Anh] L1-LECH-GIO — đo lệch giờ máy chủ và máy bán.
import { afterEach, expect, it } from 'vitest';
import { clockSkew, measureSkew, noteServerTime, skewMinutes, skewWarns, watchClock } from '../src/model/clock';
import { httpCall } from '../src/model/http';
import type { ActionRoutes } from '@bizcity/web-shell/action-client';

const T = Date.parse('2026-12-28T03:00:00.000Z'), at = (ms: number) => new Date(T + ms).toUTCString();
afterEach(() => noteServerTime(at(0), T, T));

it('lệch = giờ máy chủ trừ giờ máy bán ở giữa lúc gửi và lúc nhận; quá 1 phút mới cảnh báo', () => {
  expect(measureSkew(at(5_000), T, T + 10_000)).toBe(0);
  expect([-3_600_000, 90_000].map((d) => measureSkew(at(d), T, T))).toEqual([-3_600_000, 90_000]);
  expect([60_000, -60_000, 60_001, -61_000].map(skewWarns)).toEqual([false, false, true, true]);
  expect([-3_600_000, 61_000, 100_000].map(skewMinutes)).toEqual([60, 1, 2]);
});
it('không đọc được giờ, chờ quá 10 giây hoặc đồng hồ lùi giữa chừng thì không lấy làm mốc', () => {
  expect([measureSkew(null, T, T), measureSkew('hôm nay', T, T), measureSkew(at(0), T, T + 10_001), measureSkew(at(0), T, T - 1)]).toEqual([null, null, null, null]);
});
it('mỗi trả lời là một lần đo, kể cả trả lời lỗi; đổi dưới 2 giây thì không báo lại', async () => {
  const seen: number[] = [], stop = watchClock(() => seen.push(clockSkew()));
  const routes = { doc: { method: 'GET', path: '/doc' } } as unknown as ActionRoutes, lech = { ms: -3_600_000 };
  const call = httpCall(routes, () => ({}), (async () => new Response('{}', { status: lech.ms ? 500 : 200, headers: { date: new Date(Date.now() + lech.ms).toUTCString() } })) as typeof fetch);
  await call('doc', {}).catch(() => undefined);
  await call('doc', {}).catch(() => undefined);
  expect(seen).toHaveLength(1);
  expect(Math.round(seen[0]! / 60_000)).toBe(-60);
  lech.ms = 0;
  await call('doc', {}).catch(() => undefined);
  expect(seen).toHaveLength(2);
  expect(skewWarns(clockSkew())).toBe(false);
  stop();
});
