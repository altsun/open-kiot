// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 10:21 PM Johnny Chu - Chu Hoàng Anh] L1-MAT-MANG-1 — MODEL thuần: gửi bù đơn bán lúc mất mạng. ADAPT open-pos@104b3075:react/src/features/fallback/store.ts (replay).
//   Khác OpenPOS: đơn chỉ rời hàng đợi khi có biên nhận mang mã đơn; hai cửa sổ thì một cửa sổ gửi; đơn máy chủ đã từ chối không được tự gửi lại mãi, chỉ gửi khi thu ngân bấm.
import type { OutboxStore, Queued } from '../../core-candidate/outbox-store';
import type { ServerError } from '../sale/attempt';
import { sum } from '../sale/money';

/** `body` đông cứng lúc bán, gửi nguyên văn. `refused`: câu máy chủ từ chối hẳn. */
export interface OfflineSale<B = unknown> { v: 1; body: B; total: string; soldAt: string; no: string; tries: number; refused?: string }
export interface SyncReceipt { sale_id: string; /** Có = đơn chờ quản lý duyệt, kèm lý do. */ review?: readonly string[] }
export type Verdict = 'login' | 'down' | 'exists' | 'refused';
export interface ReplayResult { stop: 'done' | 'login' | 'down' | 'busy'; sent: number; pending: number; review: string[] }

/** login: hết phiên; down: máy chủ chưa trả lời được, thử lại sau; exists: khoá này đã gửi với nội dung khác, phải tra đơn; refused: máy chủ đọc được đơn và không nhận. */
export function verdictOf(error: unknown): Verdict {
  const e = (error ?? {}) as ServerError, s = e.status ?? 0;
  if (s === 401) return 'login';
  if (typeof e.code !== 'string' || e.code === 'NETWORK_ERROR' || s < 400 || s >= 500 || s === 408 || s === 425 || s === 429) return 'down';
  return e.code === 'IDEMPOTENCY_CONFLICT' ? 'exists' : 'refused';
}

export interface ReplayEnv<B> {
  store: OutboxStore<OfflineSale<B>>;
  scope: string;
  send: (key: string, body: B) => Promise<SyncReceipt>;
  /** Khoá này đã có đơn ở máy chủ chưa. */
  find: (key: string) => Promise<boolean>;
  /** Gửi cả đơn đã bị từ chối (thu ngân bấm Gửi lại ngay). */
  retryRefused?: boolean;
  locks?: LockManager;
}

async function drain<B>({ store, scope, send, find, retryRefused = false }: ReplayEnv<B>): Promise<ReplayResult> {
  const out: ReplayResult = { stop: 'done', sent: 0, pending: 0, review: [] };
  const drop = async (q: Queued<OfflineSale<B>>) => { await store.remove(q.seq); out.sent++; };
  for (const row of await store.list(scope)) {
    const q = await store.get(row.seq); // cửa sổ khác có thể vừa gửi xong
    if (!q || (q.item.refused !== undefined && !retryRefused)) continue;
    try {
      const r = await send(q.key, q.item.body);
      if (typeof r?.sale_id !== 'string' || !r.sale_id) throw new Error('NO_RECEIPT'); // trang chào wifi trả 200 không phải biên nhận
      await drop(q);
      if (r.review) { out.pending++; out.review.push(...r.review); }
    } catch (error) {
      let v = verdictOf(error);
      if (v === 'exists') {
        try { if (await find(q.key)) { await drop(q); continue; } v = 'refused'; } catch (e) { v = verdictOf(e) === 'login' ? 'login' : 'down'; }
      }
      if (v === 'login') return { ...out, stop: 'login' };
      const said = String((error as ServerError | null)?.message ?? '');
      await store.update(q.seq, (x) => ({ ...x, tries: x.tries + 1, ...(v === 'refused' ? { refused: said } : {}) }));
      if (v === 'down') return { ...out, stop: 'down' };
    }
  }
  return out;
}

/** Gửi theo thứ tự lập đơn. Cửa sổ khác đang gửi thì thôi. Trình duyệt không có khoá (http ngoài localhost) thì hai cửa sổ có thể cùng gửi một đơn: cùng khoá, máy chủ chỉ ghi một. */
export function replay<B>(env: ReplayEnv<B>): Promise<ReplayResult> {
  const locks = env.locks ?? globalThis.navigator?.locks;
  if (!locks) return drain(env);
  return locks.request(`open-kiot-gui-bu:${env.scope}`, { ifAvailable: true }, (lock) => (lock ? drain(env) : { stop: 'busy' as const, sent: 0, pending: 0, review: [] })) as Promise<ReplayResult>;
}

export interface Left { waiting: number; refused: number; total: string }
/** Còn bao nhiêu đơn, bao nhiêu tiền chưa về máy chủ; đơn bị từ chối vẫn là tiền trong két nên vẫn tính vào tổng. */
export const leftOf = (rows: readonly { item: Pick<OfflineSale, 'total' | 'refused'> }[]): Left => {
  const refused = rows.filter((r) => r.item.refused !== undefined).length;
  return { waiting: rows.length - refused, refused, total: sum(rows.map((r) => r.item.total)) };
};
/** Ghi chú ca khi chốt mà còn đơn chưa gửi; máy chủ nhận tối đa 500 ký tự. */
export const closeNote = (l: Left, reason: string, money: (v: string) => string): string =>
  `Còn ${l.waiting + l.refused} đơn mất mạng chưa gửi (${money(l.total)}): ${reason.trim()}`.slice(0, 500);
