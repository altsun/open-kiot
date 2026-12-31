// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-31 10:30 PM Johnny Chu - Chu Hoàng Anh] P-OFF-DUYET-MAN — MODEL màn duyệt đơn bán lúc mất mạng: hợp đồng API (docs/contracts/BAN-MAT-MANG-v1.md mục 7, 8), bộ lọc nằm trên địa chỉ, phần chênh và vì sao chưa duyệt được. Cột và bộ lọc theo open-ketoan modules/pos/web/screens/DonMatMangChoDuyet.tsx (NT-BH-077).
import type { ShellT } from '@bizcity/web-shell/i18n-core';
import type { KeyedCall } from '../http';
import { errorCode, type ServerError } from '../sale/attempt';
import { cashierError } from '../sale/errors';
import type { OrderDetail } from '../orders/api';
import { minus, sign, type Fmt } from '../sale/money';
import type { MethodAmount, ShiftReport } from '../shift/api';

export const REVIEW_HASH = '#/duyet-mat-mang', LATE_HASH = `${REVIEW_HASH}/ca`, APPROVE = 'kiot:mat-mang-duyet';
export const isReviewHash = (hash: string): boolean => /^#\/?duyet-mat-mang(\/|\?|$)/.test(hash);
export const isLateHash = (hash: string): boolean => /^#\/?duyet-mat-mang\/ca(\?|$)/.test(hash);
export const canApprove = (permissions: readonly string[] | undefined): boolean => Boolean(permissions?.includes(APPROVE));
/** Người chỉ duyệt, không bán (kế toán): mở máy bán thì vào thẳng màn này thay cho màn bán. */
export const reviewOnly = (permissions: readonly string[] | undefined): boolean => canApprove(permissions) && !permissions!.includes('kiot:ban-hang-lap');

/** Mã lý do của máy chủ (apps/api/src/ban-mat-mang/ly-do.ts). Mỗi mã có `om_r.<MÃ>` là tên ngắn, `om_why.<MÃ>` là câu giải thích. */
export const REASONS = ['PRICE_MISMATCH', 'TOTAL_MISMATCH', 'TAX_MISMATCH', 'UNIT_MISMATCH', 'PROMO_VERSION_STALE', 'PROMO_MISMATCH', 'PROMO_QUOTA', 'STOCK_SHORT', 'QTY_DECIMAL', 'MANUAL_NO_RIGHT', 'ITEM_NOT_SELLABLE', 'HISTORY_MISSING',
  'SALE_NO_INVALID', 'CLOCK_SKEW', 'CASHIER_NO_RIGHT', 'COUNTER_CLOSED', 'SALE_RULE', 'BOOK_CLOSED', 'SHIFT_MISSING'] as const;
export interface Why { reason: string; message: string; items?: string[] }
/** Mã máy chủ mới thêm mà màn chưa biết: dùng câu của máy chủ. */
export const reasonName = (r: Why, t: ShellT): string => ((REASONS as readonly string[]).includes(r.reason) ? t(`om_r.${r.reason}`) : r.message);
export const reasonText = (r: Why, t: ShellT): string => ((REASONS as readonly string[]).includes(r.reason) ? t(`om_why.${r.reason}`) : r.message);

/** Câu của máy chủ chỉ nhắc lại câu giải thích thì không hiện thêm; các mã còn lại có chi tiết riêng (mức tối thiểu, mốc khoá sổ, tên chương trình…). */
const PLAIN: readonly string[] = ['PRICE_MISMATCH', 'TOTAL_MISMATCH', 'TAX_MISMATCH', 'UNIT_MISMATCH', 'PROMO_VERSION_STALE', 'SHIFT_MISSING', 'CLOCK_SKEW', 'CASHIER_NO_RIGHT'];
export const reasonDetail = (r: Why): string => (PLAIN.includes(r.reason) || !(REASONS as readonly string[]).includes(r.reason) ? '' : r.message);

export type Status = 'pending' | 'approved' | 'all';
export interface OfflineSale { sale_id: string; sale_no: string; printed_no: string; quay: string; branch: string; business_date: string; created_at: string; received_at: string; cashier_name: string; sent_by_name: string; seller_unverified: boolean;
  total: string; recomputed_total: string | null; reasons: Why[]; review_status: '' | 'pending' | 'approved'; decided_by_name: string; decided_at: string | null; note: string; can_approve: boolean }
export interface ReviewPage { items: OfflineSale[]; next_cursor: string | null; pending: number }
export interface Count { count: number; total: string }
export interface ClosedShift { ca_id: string; quay: string; branch: string; opened_at: string; closed_at: string; closed_by_name: string; difference: string; offline_pending: (Count & { reason: string }) | null; late_offline: Count; after_close: Count }
export interface LatePart extends Count { by_payment: MethodAmount[] }
export type ClosedReport = ShiftReport & { closed_by_name?: string; offline_pending?: (Count & { reason: string }) | null; late_offline: LatePart; after_close: LatePart };

/** Bộ lọc nằm trên địa chỉ: tải lại trang hay gửi địa chỉ cho người khác vẫn đúng danh sách. */
export interface Filter { status: Status; from: string; to: string; branch: string; q: string }
const DAY = /^\d{4}-\d{2}-\d{2}$/;
export function filterOf(hash: string): Filter {
  const p = new URLSearchParams(hash.split('?')[1] ?? ''), day = (k: string) => { const v = p.get(k) ?? ''; return DAY.test(v) ? v : ''; }, s = p.get('tt');
  return { status: s === 'approved' || s === 'all' ? s : 'pending', from: day('tu'), to: day('den'), branch: p.get('cn') ?? '', q: (p.get('q') ?? '').slice(0, 100) };
}
export function filterHash(f: Filter): string {
  const p = new URLSearchParams(Object.entries({ tt: f.status === 'pending' ? '' : f.status, tu: f.from, den: f.to, cn: f.branch, q: f.q.trim() }).filter(([, v]) => v)).toString();
  return p ? `${REVIEW_HASH}?${p}` : REVIEW_HASH;
}
export const badRange = (f: Pick<Filter, 'from' | 'to'>): boolean => f.from !== '' && f.to !== '' && f.from > f.to;

/** Đã thu trừ số máy chủ tính: dương là thu thừa, âm là thu thiếu. null = máy chủ không tính lại được. */
export const gapOf = (x: Pick<OfflineSale, 'total' | 'recomputed_total'>): string | null => (x.recomputed_total === null ? null : minus(x.total, x.recomputed_total));
export const gapText = (gap: string | null, show: (v: string) => string): string => (gap === null ? '—' : `${sign(gap) > 0 ? '+' : ''}${show(gap)}`);
/** Vì sao người này chưa duyệt được: có quyền mà máy chủ không cho thì chỉ vì chính họ bán đơn đó. */
export const blockedBy = (x: Pick<OfflineSale, 'review_status' | 'can_approve'>, allowed: boolean): 'own' | 'no_right' | null => (x.review_status !== 'pending' || x.can_approve ? null : allowed ? 'own' : 'no_right');

/** `retry`: chưa rõ máy chủ đã ghi chưa; gửi lại không duyệt hai lần. `stale`: đơn đã đổi, đọc lại danh sách. */
export interface ApproveProblem { text: string; code: string; retry: boolean; stale: boolean }
const OWN = ['OFFLINE_SELF_APPROVE', 'OFFLINE_NOT_PENDING', 'BRANCH_OUT_OF_SCOPE'] as const;
export function approveProblem(err: unknown, t: ShellT, f: Fmt): ApproveProblem {
  const e = (err ?? {}) as ServerError & { status?: number }, code = errorCode(err), stale = code === 'OFFLINE_NOT_PENDING' || e.status === 404;
  if ((OWN as readonly string[]).includes(code)) return { text: t(`om_err.${code}`), code, retry: false, stale };
  if (e.status === 404) return { text: t('om_err.GONE'), code, retry: false, stale };
  if (!e.status || e.status >= 500 || e.status === 408) return { text: t('om_err.UNSURE'), code, retry: true, stale };
  const x = cashierError(err, [], t, f);
  return { text: [x.title, x.hint].filter(Boolean).join('. '), code, retry: false, stale };
}

const READ = { timeoutMs: 10_000 };
export const LIMIT = 50;
const filled = (o: Record<string, string | null | undefined>) => Object.fromEntries(Object.entries(o).filter(([, v]) => v));
export const reviewApi = (call: KeyedCall) => ({
  list: (f: Filter, cursor: string | null, limit = LIMIT): Promise<ReviewPage> => call('kiot.offline.list', { status: f.status, limit, ...filled({ from: f.from, to: f.to, branch: f.branch, q: f.q.trim(), cursor }) }, READ) as Promise<ReviewPage>,
  pending: async (): Promise<number> => ((await call('kiot.offline.list', { status: 'pending', limit: 1 }, READ)) as ReviewPage).pending,
  sale: (saleId: string): Promise<OrderDetail> => call('kiot.sale.get', { sale_id: saleId }, READ) as Promise<OrderDetail>,
  /** Duyệt lại một đơn đã duyệt thì máy chủ trả kết quả cũ, không gửi Kế toán lần hai. */
  approve: (saleId: string, note: string): Promise<OfflineSale> => call('kiot.offline.approve', { sale_id: saleId, note: note.trim() }, { timeoutMs: 20_000 }) as Promise<OfflineSale>,
  closed: (quay: string | null, late: boolean, cursor: string | null): Promise<{ items: ClosedShift[]; next_cursor: string | null }> => call('kiot.ca.closed', { late: String(late), ...filled({ quay, cursor }) }, READ) as Promise<{ items: ClosedShift[]; next_cursor: string | null }>,
  report: (caId: string): Promise<ClosedReport> => call('kiot.ca.get', { ca_id: caId }, READ) as Promise<ClosedReport>,
});
export type ReviewApi = ReturnType<typeof reviewApi>;
