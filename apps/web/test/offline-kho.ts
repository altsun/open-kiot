// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 11:10 PM Johnny Chu - Chu Hoàng Anh] L1-MAT-MANG-3 — kho trong bộ nhớ cho ca đơn vị của bán khi mất mạng; mỗi lần gọi là một giao dịch, như IndexedDB. IndexedDB thật do E2E kiểm.
import type { LocalStore } from '../src/core-candidate/local-store';
import type { OutboxStore, Queued } from '../src/core-candidate/outbox-store';

export function memoryStore(): LocalStore {
  const m = new Map<string, unknown>(), copy = <T>(v: T): T => (v === undefined ? v : structuredClone(v));
  return { get: async (k) => copy(m.get(k)), set: async (k, v) => { m.set(k, copy(v)); }, delete: async (k) => { m.delete(k); }, update: async (k, f) => { const x = f(copy(m.get(k))); m.set(k, copy(x.value)); return x.result; } };
}
export function memoryOutbox<T>(): OutboxStore<T> & { rows: Queued<T>[]; broken: boolean } {
  let n = 0;
  const o = {
    rows: [] as Queued<T>[], broken: false,
    add: async (scope: string, key: string, item: T) => { if (o.broken) throw new Error('QuotaExceededError'); if (o.rows.some((r) => r.scope === scope && r.key === key)) return false; o.rows.push({ seq: ++n, key, scope, item: structuredClone(item) }); return true; },
    scopes: async (prefix: string) => [...new Set(o.rows.map((r) => r.scope).filter((s) => s.startsWith(prefix)))].sort(),
    list: async (scope: string) => o.rows.filter((r) => r.scope === scope).map((r) => ({ ...r })), get: async (seq: number) => o.rows.find((r) => r.seq === seq),
    update: async (seq: number, f: (x: T) => T) => { const r = o.rows.find((x) => x.seq === seq); if (r) r.item = f(r.item); }, remove: async (seq: number) => { o.rows = o.rows.filter((r) => r.seq !== seq); },
  };
  return o;
}
