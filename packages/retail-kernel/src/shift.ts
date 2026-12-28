// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer kernel
// [2026-12-27 10:00 AM Johnny Chu - Chu Hoàng Anh] POS-CA — số liệu ca bán và đếm két, hàm thuần (không CSDL).
//   Port từ open-ketoan modules/pos/api/domain/shifts.ts (shiftNumbers) và open-pos react/src/features/shift/cashCount.ts (DENOMS, cashCountOf).
//   Tiền là chuỗi thập phân 2 số lẻ, tính bằng bigint (ADR-0011) — không dùng number như bản gốc.
//   Két phải có = tiền đầu ca + tiền mặt bán (đã trừ thối) − tiền mặt chi hoàn. Chênh lệch = đếm được − phải có (âm = thiếu).
// [2026-12-28 06:00 PM Johnny Chu - Chu Hoàng Anh] L3-CA-CHUYEN-TIEN — trừ thêm tiền mặt mang ra khỏi két bằng phiếu chuyển tiền trong ca (NT-BH-123; open-ketoan@e387cf7f4:modules/pos/api/domain/shifts.ts:44-90, 113).
import { SCALE, fromScaled, toScaled } from './decimal.js';

/** Mệnh giá đếm két (VND) — open-pos cashCount.ts:6. */
export const DENOMS = [500_000, 200_000, 100_000, 50_000, 20_000, 10_000, 5_000, 2_000, 1_000] as const;

export class ShiftRuleError extends Error {
  constructor(public readonly code: string, message: string, public readonly details: Record<string, unknown> = {}) { super(message); }
}

const M = (v: string) => toScaled(v, SCALE.money);
const S = (v: bigint) => fromScaled(v, SCALE.money);

export interface CashCountLine { denom: number; qty: number }

/** Tổng đếm theo mệnh giá + tiền lẻ khác. Mệnh giá phải thuộc DENOMS, không trùng; số tờ nguyên ≥ 0. */
export function cashCountTotal(lines: readonly CashCountLine[], other = '0'): string {
  const seen = new Set<number>();
  let sum = M(other);
  if (sum < 0n) throw new ShiftRuleError('CASH_COUNT_INVALID', 'Tiền lẻ khác không được âm', { field: 'cash_other' });
  for (const l of lines) {
    if (!(DENOMS as readonly number[]).includes(l.denom)) throw new ShiftRuleError('CASH_COUNT_INVALID', `Mệnh giá ${l.denom} không có trong bảng đếm`, { field: 'cash_count', denom: l.denom });
    if (seen.has(l.denom)) throw new ShiftRuleError('CASH_COUNT_INVALID', `Mệnh giá ${l.denom} ghi hai lần`, { field: 'cash_count', denom: l.denom });
    if (!Number.isInteger(l.qty) || l.qty < 0) throw new ShiftRuleError('CASH_COUNT_INVALID', 'Số tờ phải là số nguyên không âm', { field: 'cash_count', denom: l.denom });
    seen.add(l.denom);
    sum += BigInt(l.denom) * BigInt(l.qty) * 100n;
  }
  return S(sum);
}

// [2026-12-27 12:00 PM Johnny Chu - Chu Hoàng Anh] L2-HUY — đơn chờ tiền QR: không tính vào số liệu ca (kể cả phần đã thu), là việc dở chặn chốt ca (open-ketoan shifts.ts:93, 115-116)
/** Một đơn trong ca: chỉ đơn hoàn tất tính doanh thu; payments là số tiền áp vào đơn (đã trừ thối). */
export interface ShiftSale { ref?: string; status: string; total: string; debt?: string; payments: readonly { method: string; amount: string }[]; /** Tiền ship thu hộ theo hình thức: vào két và hình thức thu, không vào doanh thu. */ ship?: readonly MethodAmount[] }
export interface MethodAmount { method: string; amount: string }
export interface ShiftNumbers {
  orderCount: number; total: string; byPayment: MethodAmount[]; cashSales: string; returnCount: number; cashRefunds: string; expectedCash: string;
  // [2026-12-27 11:19 AM Johnny Chu - Chu Hoàng Anh] L2-NO — phần khách nợ của đơn trong ca: không vào két, không vào hình thức thu (open-ketoan shifts.ts:39-40, 107-108)
  debtSales: string; debtOrderCount: number;
  // [2026-12-27 03:30 PM Johnny Chu - Chu Hoàng Anh] L2-TNO — thu nợ cũ trong ca, theo hình thức; phần tiền mặt cộng vào két phải có, không phải doanh thu (open-ketoan domain/shifts.ts:97-112)
  debtCollected: MethodAmount[]; cashDebtCollected: string;
  /** Tiền ship thu hộ trong ca, đã nằm trong byPayment (open-ketoan domain/shifts.ts:29, 42, 113). */ shipCollected: string;
  /** Tiền mặt chuyển khỏi két trong ca (nộp ngân hàng, chuyển chi nhánh khác), đã trừ ở expectedCash. */ cashTransferOut: string;
  blockers: { kind: 'awaiting_payment'; ref: string; message: string }[];
}

export function shiftNumbers(input: {
  openingCash: string; sales: readonly ShiftSale[]; refunds?: readonly { method: string; amount: string }[]; collections?: readonly MethodAmount[]; transfersOut?: readonly { amount: string }[]; cashCode?: string;
}): ShiftNumbers {
  const cash = input.cashCode ?? 'TM';
  const done = input.sales.filter((s) => s.status !== 'voided' && s.status !== 'awaiting_payment');
  const by = new Map<string, bigint>();
  let total = 0n, ship = 0n;
  for (const s of done) {
    total += M(s.total);
    for (const p of [...s.payments, ...(s.ship ?? [])]) by.set(p.method, (by.get(p.method) ?? 0n) + M(p.amount));
    for (const p of s.ship ?? []) ship += M(p.amount);
  }
  const indebted = done.filter((s) => M(s.debt ?? '0') > 0n);
  const refunds = input.refunds ?? [];
  const cashSales = by.get(cash) ?? 0n;
  const cashRefunds = refunds.filter((r) => r.method === cash).reduce((t, r) => t + M(r.amount), 0n);
  const coll = new Map<string, bigint>();
  for (const c of input.collections ?? []) coll.set(c.method, (coll.get(c.method) ?? 0n) + M(c.amount));
  const cashDebt = coll.get(cash) ?? 0n;
  const moved = (input.transfersOut ?? []).reduce((t, x) => t + M(x.amount), 0n);
  const sorted = (m: Map<string, bigint>) => [...m].sort((a, b) => (b[1] > a[1] ? 1 : b[1] < a[1] ? -1 : a[0].localeCompare(b[0]))).map(([method, amount]) => ({ method, amount: S(amount) }));
  return {
    orderCount: done.length,
    total: S(total),
    byPayment: sorted(by),
    cashSales: S(cashSales),
    returnCount: refunds.length,
    cashRefunds: S(cashRefunds),
    expectedCash: S(M(input.openingCash) + cashSales + cashDebt - cashRefunds - moved),
    debtSales: S(indebted.reduce((t, s) => t + M(s.debt!), 0n)),
    debtOrderCount: indebted.length,
    debtCollected: sorted(coll),
    cashDebtCollected: S(cashDebt),
    shipCollected: S(ship),
    cashTransferOut: S(moved),
    blockers: input.sales.filter((s) => s.status === 'awaiting_payment').map((s) => ({ kind: 'awaiting_payment', ref: s.ref ?? '', message: `Đơn ${s.ref ?? ''} còn chờ trả tiền` })),
  };
}

/** Chênh lệch két khi chốt: đếm được − phải có (âm = thiếu). */
export const cashDifference = (counted: string, expected: string): string => S(M(counted) - M(expected));
