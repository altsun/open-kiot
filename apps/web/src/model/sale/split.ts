// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 11:10 AM Johnny Chu - Chu Hoàng Anh] P3-2 — MODEL thuần: chia tiền nhiều hình thức. ADAPT từ open-pos@104b3075:react/packages/pos-core/src/split.ts (bày sẵn mọi hình thức,
//   phần chênh tự dồn về dòng cân bằng) — đổi sang chuỗi thập phân + bigint, bỏ voucher mệnh giá (chưa có danh mục mệnh giá), câu chữ ra ngoài (i18n).
import { SCALE, fromScaled, toScaled } from '@open-kiot/retail-kernel';
import type { PaymentPart } from './attempt';

/** Hình thức thu tại quầy. CK = thu ngân đã thấy tiền; QR = đơn chờ tiền về. OpenPOS có cổng QR thì ẩn Chuyển khoản; Kiot chưa nối cổng nên giữ cả hai. */
export const PAY_METHODS = ['TM', 'CK', 'POS', 'QR'] as const;
export type PayMethod = (typeof PAY_METHODS)[number];
/** Giá trị ô "Hình thức TT": một hình thức hoặc SPLIT = Đa hình thức. */
export type PayChoice = PayMethod | 'SPLIT';
export const PAY_CHOICES: readonly PayChoice[] = [...PAY_METHODS, 'SPLIT'];
/** Phím ghi kèm trong ô. */
export const PAY_KEY: Partial<Record<PayChoice, string>> = { TM: 'F7', CK: 'F8', SPLIT: 'F9' };
/** Dòng cân bằng khi mở hộp: hình thức đã chọn; Đa hình thức ⇒ chuyển khoản (QR → thẻ → tiền mặt ở OpenPOS, Kiot chưa có QR). */
export const balanceOf = (c: PayChoice): PayMethod => (c === 'SPLIT' ? 'CK' : c);
export interface SplitRow { method: PayMethod; amount: string; active: boolean }

const M = (v: string) => toScaled(v, SCALE.money);
const S = (v: bigint) => fromScaled(v, SCALE.money);
const max0 = (v: bigint) => (v > 0n ? v : 0n);

/** Mở hộp: cả tổng đơn nằm ở một hình thức (dòng cân bằng). */
export const initialSplit = (total: string, balance: PayMethod = 'TM'): SplitRow[] =>
  PAY_METHODS.map((method) => ({ method, active: method === balance, amount: method === balance ? total : '0' }));

/** Còn thiếu (âm = thừa), không tính dòng `except`. */
export function remaining(rows: readonly SplitRow[], total: string, except = -1): string {
  return S(rows.reduce((t, r, i) => (i === except || !r.active ? t : t - M(r.amount)), M(total)));
}

function rebalance(rows: SplitRow[], total: string, balance: PayMethod, edited: number): SplitRow[] {
  const i = rows.findIndex((r) => r.method === balance);
  if (i < 0 || i === edited || !rows[i]!.active) return rows;
  return rows.map((r, k) => (k === i ? { ...r, amount: S(max0(M(remaining(rows, total, i)))) } : r));
}

export function toggleRow(rows: readonly SplitRow[], index: number, total: string, balance: PayMethod): SplitRow[] {
  const next = rows.map((r, i) => (i !== index ? r : { ...r, active: !r.active, amount: r.active ? '0' : S(max0(M(remaining(rows, total, index)))) }));
  return rebalance(next, total, balance, index);
}

export function setAmount(rows: readonly SplitRow[], index: number, value: string, total: string, balance: PayMethod): SplitRow[] {
  const v = M(value) > M(total) ? total : value;
  return rebalance(rows.map((r, i) => (i === index ? { ...r, amount: v, active: M(v) > 0n ? true : r.active } : r)), total, balance, index);
}

export type SplitIssue = { code: 'none' } | { code: 'zero'; method: PayMethod } | { code: 'short' | 'over'; amount: string } | { code: 'tendered' };

export function splitIssue(rows: readonly SplitRow[], total: string, tendered: string | null): SplitIssue | null {
  const on = rows.filter((r) => r.active);
  if (on.length === 0) return { code: 'none' };
  const zero = on.find((r) => M(r.amount) <= 0n);
  if (zero) return { code: 'zero', method: zero.method };
  const left = M(remaining(rows, total));
  if (left !== 0n) return { code: left > 0n ? 'short' : 'over', amount: S(left > 0n ? left : -left) };
  const cash = on.find((r) => r.method === 'TM');
  return cash && tendered !== null && M(tendered) < M(cash.amount) ? { code: 'tendered' } : null;
}

/** Các phần gửi máy chủ; tiền khách đưa chỉ gắn vào phần tiền mặt. */
export const splitParts = (rows: readonly SplitRow[], tendered: string | null): PaymentPart[] =>
  rows.filter((r) => r.active).map((r) => ({ method: r.method, amount: r.amount, ...(r.method === 'TM' && tendered !== null ? { tendered } : {}) }));

/** Ghi nợ phần còn thiếu: chỉ thu số khách đưa; đưa 0 đồng thì không có dòng thu. */
export const owedCashParts = (given: string): PaymentPart[] => (M(given) > 0n ? [{ method: 'TM', amount: given, tendered: given }] : []);

/** Đổi hàng ngang giá: khách không trả thêm ⇒ không có dòng thu. */
export const cashParts = (total: string, tendered: string | null): PaymentPart[] => (M(total) > 0n ? [{ method: 'TM', amount: total, tendered: tendered ?? total }] : []);
