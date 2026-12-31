// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-31 08:05 PM Johnny Chu - Chu Hoàng Anh] L1-MAT-MANG-3 — đơn chưa gửi của ca đang chốt; ghi chú ca nhận số đơn và tổng (POS-UIB-079, POS-UIA-324).
// [2026-12-31 07:05 PM Johnny Chu - Chu Hoàng Anh] MM-4 — mọi lỗi 4xx của riêng một đơn (404, 413, giờ lập ở tương lai) cũng theo luật ba lần, không dừng hàng đợi mãi.
// [2026-12-30 05:54 PM Johnny Chu - Chu Hoàng Anh] MM-4 — một đơn luôn lỗi không chặn đơn sau: đủ 3 lần thì gửi tiếp đơn sau, có đơn sau được nhận mới chuyển đơn lỗi sang xử lý tay.
// [2026-12-28 10:21 PM Johnny Chu - Chu Hoàng Anh] L1-MAT-MANG-1 — MODEL thuần: gửi bù đơn bán lúc mất mạng (docs/contracts/BAN-MAT-MANG-v1.md mục 5, 6). ADAPT open-pos@104b3075:react/src/features/fallback/store.ts (replay).
//   Khác OpenPOS: đơn chỉ rời hàng đợi khi có biên nhận mang mã đơn; hai cửa sổ thì một cửa sổ gửi; đơn máy chủ đã từ chối không được tự gửi lại mãi, chỉ gửi khi thu ngân bấm.
import type { OutboxStore, Queued } from '../../core-candidate/outbox-store';
import type { ServerError } from '../sale/attempt';
import { sum } from '../sale/money';

/** `body` đông cứng lúc bán, gửi nguyên văn. `refused`: câu máy chủ từ chối hẳn. */
export interface OfflineSale<B = unknown> { v: 1; body: B; total: string; soldAt: string; no: string; /** Số lần máy chủ đã trả lời mà không nhận. */ tries: number; refused?: string; /** Câu của lần lỗi gần nhất khi chưa rõ lỗi do đơn hay do máy chủ. */ trouble?: string }
export interface SyncReceipt { sale_id: string; /** Có = đơn chờ quản lý duyệt, kèm lý do. */ review?: readonly string[] }
export type Verdict = 'login' | 'down' | 'sick' | 'refused';
/** Máy chủ đã trả lời chừng này lần mà vẫn không nhận thì đi tiếp đơn sau. */
export const MAX_TRIES = 3;
/** stuck: máy chủ có trả lời, còn đơn chưa nhận được; không phải mất mạng. */
export interface ReplayResult { stop: 'done' | 'login' | 'down' | 'stuck' | 'busy'; sent: number; pending: number; review: string[] }

/** login: hết phiên hoặc người này không được gửi; down: chưa trả lời được, thử lại sau; sick: có trả lời là chưa nhận, có thể do đơn hoặc do máy chủ; refused: máy chủ đọc được đơn và không nhận. Máy chủ nói rõ ở details.queue thì theo đó. */
export function verdictOf(error: unknown): Verdict {
  const e = (error ?? {}) as ServerError, s = e.status ?? 0, said = e.details?.queue;
  if (said === 'login' || said === 'hold') return said === 'hold' ? 'refused' : 'login';
  if (s === 408 || s === 425 || s === 429 || s < 400) return 'down';
  if (said === 'retry') return s < 500 ? 'sick' : 'down'; // 409 OFFLINE_TIME_FUTURE: máy từng chạy sai giờ thì đơn đó đúng là phải chờ, các đơn sau thì không
  if (s === 401 || s === 403) return 'login';
  return s === 400 && typeof e.code === 'string' && e.code !== 'NETWORK_ERROR' ? 'refused' : 'sick';
}
const said = (e: ServerError): string => String(e.message || e.code || `Lỗi ${e.status ?? ''}`);

export interface ReplayEnv<B> {
  store: OutboxStore<OfflineSale<B>>;
  scope: string;
  /** `seq` tăng theo thứ tự lập; khoá đã có đơn ở máy chủ thì máy chủ trả đúng đơn đó. */
  send: (row: Queued<OfflineSale<B>>) => Promise<SyncReceipt>;
  /** Gửi cả đơn đã bị từ chối (thu ngân bấm Gửi lại ngay). */
  retryRefused?: boolean;
  locks?: LockManager;
}

async function drain<B>({ store, scope, send, retryRefused = false }: ReplayEnv<B>): Promise<ReplayResult> {
  const out: ReplayResult = { stop: 'done', sent: 0, pending: 0, review: [] };
  /** Đơn lỗi đủ số lần, đã bỏ qua trong lượt này; `proven`: sau nó có đơn được nhận, tức là lỗi của riêng đơn chứ không phải của máy chủ. */
  const skipped: { seq: number; proven: boolean }[] = [];
  let crashed = false;
  const one = async (q: Queued<OfflineSale<B>>): Promise<Verdict | 'sent'> => {
    try {
      const r = await send(q);
      if (typeof r?.sale_id !== 'string' || !r.sale_id) throw new Error('NO_RECEIPT'); // trang chào wifi trả 200 không phải biên nhận
      await store.remove(q.seq);
      out.sent++;
      if (r.review) { out.pending++; out.review.push(...r.review); }
      return 'sent';
    } catch (error) {
      const v = verdictOf(error), e = (error ?? {}) as ServerError;
      if (v !== 'refused' && v !== 'sick') return v;
      crashed = v === 'sick' && (e.status ?? 0) >= 500;
      // đơn đã nằm ở phần xử lý tay thì chỉ thay câu, không quay lại hàng chờ
      await store.update(q.seq, (x) => ({ ...x, tries: x.tries + 1, ...(v === 'refused' || x.refused !== undefined ? { refused: said(e) } : { trouble: said(e) }) }));
      return v;
    }
  };
  for (const row of await store.list(scope)) {
    const q = await store.get(row.seq); // cửa sổ khác có thể vừa gửi xong
    if (!q || (q.item.refused !== undefined && !retryRefused)) continue;
    const { tries, refused } = q.item, v = await one(q);
    if (v === 'login' || v === 'down') return { ...out, stop: v };
    if (v === 'sent') for (const x of skipped) x.proven = true;
    if (v !== 'sick' || refused !== undefined) continue;
    if (tries + 1 < MAX_TRIES) return { ...out, stop: crashed ? 'down' : 'stuck' };
    skipped.push({ seq: q.seq, proven: false });
  }
  // máy chủ có thể vừa sống lại giữa lượt: thử thêm một lần rồi mới chuyển sang xử lý tay
  for (const { seq } of skipped.filter((x) => x.proven)) {
    const q = await store.get(seq), v = q && await one(q);
    if (v === 'login' || v === 'down') return { ...out, stop: v };
    if (v === 'sick') await store.update(seq, (x) => ({ ...x, refused: x.trouble ?? '' }));
  }
  return skipped.some((x) => !x.proven) ? { ...out, stop: crashed ? 'down' : 'stuck' } : out;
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
export interface Owed { count: number; total: string }
/** Đơn lập từ lúc mở ca, tính cả đơn máy chủ từ chối vì tiền đã ở trong két. Máy chủ xếp đơn gửi bù vào ca lúc bán, nên đơn của ca trước không khai lại ở ca này. */
export const owedOf = (rows: readonly { item: Pick<OfflineSale, 'total' | 'soldAt'> }[], since: string): Owed => {
  const own = rows.filter((r) => !(Date.parse(r.item.soldAt) < Date.parse(since))); // giờ không đọc được thì vẫn khai
  return { count: own.length, total: sum(own.map((r) => r.item.total)) };
};
/** Ghi chú ca khi chốt mà còn đơn chưa gửi; máy chủ nhận tối đa 500 ký tự. */
export const closeNote = (l: Owed, reason: string, money: (v: string) => string): string =>
  `Còn ${l.count} đơn mất mạng chưa gửi (${money(l.total)}): ${reason.trim()}`.slice(0, 500);
