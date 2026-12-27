// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer kernel
// [2026-12-27 12:40 PM Johnny Chu - Chu Hoàng Anh] L4-DINH-MUC — định mức tồn (tồn max): tốc độ bán, số gợi ý, bước của phiếu đăng ký (thuần, không I/O).
//   Nguồn: open-pos@104b3075 includes/stock-max/class-tgs-pos-stock-max-sell-speed.php:74 (bán / ngày), react/src/features/thietLap/maxRequest.ts (dòng không đổi bỏ qua);
//   open-ketoan@e387cf7f4 modules/mua-hang/domain/src/ton-max.ts:178 suggestMax, apps/api/src/phan-he/mua-hang/ton-max.ts:738 (trạng thái phiếu). Số lượng là chuỗi theo ĐVT nhỏ nhất.
import { divRound, fromScaled, SCALE, toScaled } from './decimal.js';

const big = (s: string) => toScaled(s, SCALE.qty);
const out = (v: bigint) => fromScaled(v, SCALE.qty);
/** open-pos DEFAULT_WINDOW_DAYS; open-ketoan DEFAULT_FORMULA.coverDays. */
export const DEFAULT_WINDOW_DAYS = 7, DEFAULT_COVER_DAYS = 7;

/** Bán trung bình một ngày = tổng bán / số ngày đo (cả ngày không bán), 4 số lẻ. */
export const avgPerDay = (total: string, windowDays: number): string => out(divRound(big(total), BigInt(Math.max(1, windowDays))));

/** Số gợi ý = bán / ngày × số ngày cần đủ hàng, làm tròn lên số nguyên, ít nhất 1; không bán thì 0. Tính thẳng từ tổng bán, không qua số trung bình đã làm tròn. */
export function suggestMax(total: string, windowDays: number, coverDays: number = DEFAULT_COVER_DAYS): string {
  const t = big(total);
  if (t <= 0n) return '0';
  const d = BigInt(Math.max(1, windowDays)) * 10_000n;
  return ((t * BigInt(coverDays) + d - 1n) / d).toString();
}

/** Cần nhập = định mức − tồn; âm là đang thừa. Chưa có định mức ⇒ null. */
export const needQty = (max: string | null, onHand: string): string | null => (max === null ? null : out(big(max) - big(onHand)));
export const sameQty = (a: string, b: string): boolean => big(a) === big(b);

export type MaxStatus = 'draft' | 'submitted' | 'approved' | 'cancelled';
export type MaxStep = 'edit' | 'approve' | 'cancel' | 'link';
export const MAX_STATUS_LABEL: Record<MaxStatus, string> = { draft: 'Nháp', submitted: 'Chờ duyệt', approved: 'Đã duyệt', cancelled: 'Đã huỷ' };
const ALLOWED: Record<MaxStep, readonly MaxStatus[]> = { edit: ['draft', 'submitted'], approve: ['submitted'], cancel: ['draft', 'submitted'], link: ['draft', 'submitted', 'approved'] };

/** Câu chặn khi phiếu không ở trạng thái làm được bước này; null = làm được. */
export function maxStepBlocked(s: MaxStatus, step: MaxStep): string | null {
  if (ALLOWED[step].includes(s)) return null;
  if (s === 'cancelled') return 'Phiếu đã huỷ';
  if (s === 'draft') return 'Phiếu nháp: gửi duyệt trước';
  return step === 'approve' ? 'Phiếu đã duyệt' : 'Phiếu đã duyệt, định mức đã ghi: lập phiếu mới để đổi';
}
