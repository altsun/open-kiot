// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 11:08 AM Johnny Chu - Chu Hoàng Anh] P3-2 — hàm gọi có khoá chống trùng do màn đưa vào và có hạn chờ: createHttpCall của lõi sinh khoá mới mỗi lần gọi, còn màn bán phải gửi lại ĐÚNG khoá cũ.
import type { ActionRoutes } from '@bizcity/web-shell/action-client';
import { createHttpCall } from '@bizcity/web-shell/action-client';
import { noteServerTime } from './clock';

export interface CallOptions { /** Idempotency-Key của ý định; bỏ trống ⇒ khoá mới. */ key?: string; timeoutMs?: number }
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- cùng kiểu trả về với Call của web-shell
export type KeyedCall = (id: string, input: Record<string, unknown>, o?: CallOptions) => Promise<any>;

/** 128 bit ngẫu nhiên dạng hex; không dùng randomUUID vì trình duyệt chỉ có hàm đó ở https / localhost. */
export const newId = (): string => Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');

/** Khoá của một lần bán: UUID v7 viết liền (48 bit giờ + ngẫu nhiên), nên xếp theo khoá là xếp theo giờ lập (POS-RULE-142). */
export function saleKey(now: number): string {
  const r = newId();
  return `${now.toString(16).padStart(12, '0')}7${r.slice(13, 16)}${((parseInt(r[16]!, 16) & 3) | 8).toString(16)}${r.slice(17)}`;
}

// [2026-12-27 09:06 PM Johnny Chu - Chu Hoàng Anh] L4-QUY-R — lõi bỏ mọi giá trị rỗng khi dựng địa chỉ GET, mà chi_nhanh rỗng nghĩa là "quầy chưa khai chi nhánh", khác với không gửi (= chưa chọn).
const keepBlankBranch = (url: string, method: string | undefined, input: Record<string, unknown>): string =>
  method === 'GET' && input.chi_nhanh === '' ? `${url}${url.includes('?') ? '&' : '?'}chi_nhanh=` : url;

export function httpCall(routes: ActionRoutes, headers: () => Record<string, string>, f: typeof fetch = (u, i) => fetch(u, i)): KeyedCall {
  return (id, input, o = {}) => {
    const key = o.key;
    /** Mỗi trả lời là một lần đo lệch giờ, kể cả trả lời lỗi. */
    const timed: typeof fetch = async (u, i) => { const at = Date.now(), r = await f(u, i); noteServerTime(r.headers.get('date'), at, Date.now()); return r; };
    return createHttpCall(routes, {
      headers, idempotencyKey: () => key ?? newId(),
      fetch: (u, i) => timed(keepBlankBranch(String(u), i?.method, input), o.timeoutMs ? { ...i, signal: AbortSignal.timeout(o.timeoutMs) } : i),
    })(id, input);
  };
}
