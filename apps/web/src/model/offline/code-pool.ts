// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 10:25 PM Johnny Chu - Chu Hoàng Anh] L1-MAT-MANG-1 — MODEL: dải số phiếu giữ sẵn trên máy (docs/contracts/BAN-MAT-MANG-v1.md mục 4). ADAPT open-pos@104b3075:react/src/features/fallback/codePool.ts.
//   Khác OpenPOS: lấy số là đọc và bỏ khỏi dải trong một giao dịch, nên hai cửa sổ không in cùng một số; mỗi dải thuộc một người và một ca, nên giữ riêng từng dải với hạn của nó thay vì gộp.
import type { LocalStore } from '../../core-candidate/local-store';

export const POOL_SIZE = 50;
export const POOL_LOW = 20;
export const POOL_WARN = 10;
/** Người lập và ca của dải; máy chủ ghi lúc cấp. */
export interface PoolOwner { cashierId: string; caId: string | null }
export interface CodeRange extends PoolOwner { id: string; codes: string[]; /** Giờ máy chủ, ISO. */ expiresAt: string }
/** Một lần xin dải: giữ khoá và nội dung tới khi có trả lời, mất trả lời thì gửi lại đúng như cũ. */
export interface RangeAsk extends PoolOwner { key: string; count: number; returnCodes: string[] }
export interface CodePool { ranges: CodeRange[]; ask?: RangeAsk }

const mine = (o: PoolOwner) => (r: PoolOwner) => r.cashierId === o.cashierId && r.caId === o.caId;
const read = (v: unknown): CodePool => {
  const p = v as CodePool | undefined;
  return p && Array.isArray(p.ranges) ? p : { ranges: [] };
};
/** Dải hết hạn thì bỏ số, giữ lại mã dải: đơn in mã tạm vẫn phải nêu dải để máy chủ biết người lập và ca. */
const live = (p: CodePool, now: number): CodePool => ({ ...p, ranges: p.ranges.map((r) => (Date.parse(r.expiresAt) <= now ? { ...r, codes: [] } : r)) });
export const codesLeft = (p: CodePool, o: PoolOwner): number => p.ranges.filter(mine(o)).reduce((n, r) => n + r.codes.length, 0);
/** Hết số: mã tạm in lên bill, máy chủ cấp số lúc gửi bù. */
export const tempCode = (intentKey: string): string => `DP${intentKey.slice(-8).toUpperCase()}`;

/** `scope` gồm đơn vị và quầy. `now`: giờ máy chủ (đã bù lệch giờ máy). */
export const codePool = (store: LocalStore, scope: string, now: () => number) => ({
  peek: async (o: PoolOwner): Promise<{ left: number; ready: boolean }> => {
    const p = live(read(await store.get(scope)), now());
    return { left: codesLeft(p, o), ready: p.ranges.some(mine(o)) };
  },
  /** Còn dưới mức thấp thì lập một lần xin cho đủ dải; null = chưa cần. Số của người khác, ca khác được rút ra để trả, không cửa sổ nào lấy được nữa. */
  begin: (o: PoolOwner, key: string): Promise<RangeAsk | null> =>
    store.update(scope, (old) => {
      const p = live(read(old), now()), left = codesLeft(p, o), had = p.ranges.some(mine(o));
      if (p.ask && mine(o)(p.ask)) return { value: p, result: p.ask };
      if (!p.ask && had && left >= POOL_LOW) return { value: p, result: null };
      const others = [...(p.ask?.returnCodes ?? []), ...p.ranges.filter((r) => !mine(o)(r)).flatMap((r) => r.codes)];
      const ask: RangeAsk = { ...o, key, count: Math.max(1, POOL_SIZE - left), returnCodes: others.slice(0, 50) };
      return { value: { ranges: p.ranges.filter(mine(o)), ask }, result: ask };
    }),
  /** Máy chủ đã cấp dải cho lần xin này; trả lời của lần xin khác thì bỏ. */
  finish: (key: string, r: CodeRange): Promise<boolean> =>
    store.update(scope, (old) => {
      const { ask, ranges } = read(old);
      return ask?.key === key ? { value: { ranges: [...ranges, r] }, result: true } : { value: { ranges, ...(ask ? { ask } : {}) }, result: false };
    }),
  /** Lấy số đầu dải và bỏ luôn khỏi dải; hết số thì code = null; chưa có dải nào của người và ca này ⇒ null, chưa bán được lúc mất mạng. */
  take: (o: PoolOwner): Promise<{ rangeId: string; code: string | null } | null> =>
    store.update(scope, (old) => {
      const p = live(read(old), now()), own = p.ranges.filter(mine(o)), from = own.find((r) => r.codes.length > 0) ?? own[own.length - 1];
      if (!from) return { value: p, result: null };
      const [code = null, ...codes] = from.codes;
      return { value: { ...p, ranges: p.ranges.map((r) => (r === from ? { ...r, codes } : r)) }, result: { rangeId: from.id, code } };
    }),
});
