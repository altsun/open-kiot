// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer kernel
// [2026-12-27 12:56 PM Johnny Chu - Chu Hoàng Anh] L4-DE-NGHI — đề nghị điều chuyển (thuần, không I/O): trạng thái, ai sửa được, lọc và kiểm dòng, xếp hàng còn tồn trước.
//   Nguồn: open-ketoan@e387cf7f4 modules/de-nghi-dieu-chuyen/api/domain/rules.ts (checkLines, canChange), service.ts (duyetDeNghi, reject);
//   open-pos@104b3075 functions/ajax/class-tgs-pos-ajax-po-request.php:501 (bỏ dòng thiếu mã / SL ≤ 0, cộng theo mã ≤ tồn), stock_first. Số lượng là chuỗi theo ĐVT nhỏ nhất.
import { fromScaled, SCALE, toScaled } from './decimal.js';

const big = (s: string) => toScaled(s, SCALE.qty);
export type RequestStatus = 'pending' | 'approved' | 'converted' | 'rejected' | 'cancelled';
export type RequestStep = 'change' | 'approve' | 'reject';
export const REQUEST_STATUS_LABEL: Record<RequestStatus, string> = { pending: 'Chờ duyệt', approved: 'Đã duyệt', converted: 'Đã lập chuyển kho', rejected: 'Từ chối', cancelled: 'Đã huỷ' };
const ALLOWED: Record<RequestStep, readonly RequestStatus[]> = { change: ['pending'], approve: ['pending', 'approved'], reject: ['pending', 'approved'] };
const ONLY: Record<RequestStep, string> = { change: 'chỉ sửa hoặc huỷ đề nghị Chờ duyệt', approve: 'chỉ duyệt đề nghị Chờ duyệt', reject: 'chỉ từ chối đề nghị Chờ duyệt hoặc Đã duyệt' };

/** Câu chặn khi trạng thái không cho làm bước này; null = làm được. */
export const requestStepBlocked = (s: RequestStatus, step: RequestStep): string | null => (ALLOWED[step].includes(s) ? null : `Đề nghị đang "${REQUEST_STATUS_LABEL[s]}": ${ONLY[step]}`);

/** Người duyệt sửa, huỷ lúc nào cũng được; người lập chỉ trong ngày lập. */
export const requestDayBlocked = (docDate: string, today: string, approver: boolean): string | null =>
  (approver || docDate === today ? null : 'Chỉ sửa hoặc huỷ đề nghị lập hôm nay: đề nghị cũ nhờ người duyệt xử lý');

export interface AskedLine { itemId: string; qty: string }
/** Bỏ dòng không có mã hoặc số lượng ≤ 0. */
export const keepLines = <T extends { itemId?: string | undefined; qty: string }>(lines: readonly T[]): (T & { itemId: string })[] => lines.filter((l): l is T & { itemId: string } => !!l.itemId && big(l.qty) > 0n);

/** Mã đầu tiên có tổng đề nghị vượt tồn kho xuất. */
export function overStock(lines: readonly AskedLine[], stock: ReadonlyMap<string, string>): { itemId: string; asked: string; have: string } | null {
  const sum = new Map<string, bigint>();
  for (const l of lines) sum.set(l.itemId, (sum.get(l.itemId) ?? 0n) + big(l.qty));
  for (const [itemId, q] of sum) { const have = big(stock.get(itemId) ?? '0'); if (q > have) return { itemId, asked: fromScaled(q, SCALE.qty), have: fromScaled(have, SCALE.qty) }; }
  return null;
}

/** Hàng còn tồn trước, tồn nhiều trước; hết tồn giữ thứ tự khớp tìm; cắt sau khi xếp. */
export const stockFirst = <T extends { qty: string }>(rows: readonly T[], limit: number): T[] =>
  rows.map((r, i) => ({ r, i, q: big(r.qty) > 0n ? big(r.qty) : 0n })).sort((a, b) => (a.q === b.q ? a.i - b.i : a.q > b.q ? -1 : 1)).slice(0, limit).map((x) => x.r);
