// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 08:05 PM Johnny Chu - Chu Hoàng Anh] P5-NQ — MODEL ai được dùng máy bán ở quầy: hợp đồng API. ADAPT open-pos@104b3075:includes/class-tgs-pos-site-permission.php:363-500.
import { newId, type KeyedCall } from '../http';

export interface CounterLimit { limited: boolean; allowed: number }
export interface CounterUser { id: string; name: string; email: string; active: boolean; allowed: boolean; counters: string[] }
export interface CounterUsers extends CounterLimit { users: CounterUser[]; total: number; page: number; size: number }

export const USERS_PER_PAGE = 50;
export const counterUsersApi = (call: KeyedCall) => ({
  list: (quay: string, q: string, page: number): Promise<CounterUsers> => call('kiot.counter-user.list', { quay, q: q.trim(), page, size: USERS_PER_PAGE }, { timeoutMs: 15_000 }) as Promise<CounterUsers>,
  set: (quay: string, user_id: string, allow: boolean): Promise<CounterLimit> => call('kiot.counter-user.set', { quay, user_id, allow }, { key: newId(), timeoutMs: 20_000 }) as Promise<CounterLimit>,
  limit: (quay: string, on: boolean, key: string): Promise<CounterLimit> => call('kiot.counter-user.limit', { quay, on }, { key, timeoutMs: 20_000 }) as Promise<CounterLimit>,
});
