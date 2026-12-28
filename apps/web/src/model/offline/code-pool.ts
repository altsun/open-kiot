// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 10:21 PM Johnny Chu - Chu Hoàng Anh] L1-MAT-MANG-1 — MODEL thuần: dải số phiếu giữ sẵn trên máy. ADAPT open-pos@104b3075:react/src/features/fallback/codePool.ts.
//   Khác OpenPOS: lấy số là đọc và bỏ khỏi dải trong một giao dịch, nên hai cửa sổ không in cùng một số. Lấy rồi mà không lập được đơn thì số bị nhảy cách.
import type { LocalStore } from '../../core-candidate/local-store';

export const POOL_SIZE = 50;
export const POOL_LOW = 20;
export const POOL_WARN = 10;
/** Hạn theo giờ máy chủ, ISO. */
export interface CodePool { codes: string[]; expiresAt: string | null }
export const emptyPool: CodePool = { codes: [], expiresAt: null };

export const livePool = (p: CodePool, now: number): CodePool => (p.expiresAt && Date.parse(p.expiresAt) <= now ? emptyPool : p);
/** Còn dưới mức thấp thì xin cho đủ dải; 0 = chưa cần. */
export const needMore = (p: CodePool): number => (p.codes.length < POOL_LOW ? POOL_SIZE - p.codes.length : 0);
/** Bỏ số trùng, giữ thứ tự cấp, lấy hạn sớm hơn. */
export function mergePool(p: CodePool, codes: readonly string[], expiresAt: string | null): CodePool {
  const all = [...new Set([...p.codes, ...codes])];
  const ends = [p.codes.length ? p.expiresAt : null, expiresAt].filter((x): x is string => x !== null).sort((a, b) => Date.parse(a) - Date.parse(b));
  return { codes: all, expiresAt: ends[0] ?? null };
}
/** Hết dải: mã tạm in lên bill, máy chủ cấp số lúc gửi bù. */
export const tempCode = (intentKey: string): string => `DP${intentKey.slice(-8).toUpperCase()}`;

const read = (v: unknown): CodePool => {
  const p = v as CodePool | undefined;
  return p && Array.isArray(p.codes) ? p : emptyPool;
};
/** `scope` gồm đơn vị và quầy: số của quầy nào chỉ dùng ở quầy đó. `now`: giờ máy chủ (đã bù lệch giờ máy). */
export const codePool = (store: LocalStore, scope: string, now: () => number) => ({
  peek: async (): Promise<CodePool> => livePool(read(await store.get(scope)), now()),
  add: (codes: readonly string[], expiresAt: string | null): Promise<CodePool> =>
    store.update(scope, (old) => { const p = mergePool(livePool(read(old), now()), codes, expiresAt); return { value: p, result: p }; }),
  /** Lấy số đầu dải và bỏ luôn khỏi dải; hết dải ⇒ null. */
  take: (): Promise<string | null> =>
    store.update(scope, (old) => { const p = livePool(read(old), now()), [first, ...codes] = p.codes; return { value: { ...p, codes }, result: first ?? null }; }),
});
