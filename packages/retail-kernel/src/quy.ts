// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer kernel
// [2026-12-27 11:05 AM Johnny Chu - Chu Hoàng Anh] L4-QUY — sổ quỹ két tiền mặt (thuần, không I/O).
//   Port open-pos@104b3075 functions/class-tgs-pos-cash-fund-service.php: entry_types (186), add_entry (299: > 0, chia hết 1.000, không ngày tương lai),
//   balance_before (718: ghi tay tính từ đầu, tự động chỉ từ ngày mở sổ), daily_book (790: bỏ ngày không phát sinh, mới nhất trước), fund_status (874).
//   Tiền là chuỗi số nguyên đồng (bigint), không float. Nộp ngân hàng ghi tay vào cột "nộp ngân hàng", không gộp vào chi khác.

export class FundRuleError extends Error {
  constructor(readonly code: string, message: string) { super(message); this.name = 'FundRuleError'; }
}

export type FundDirection = 'in' | 'out';
export const FUND_ENTRY_TYPES = {
  company_float: { label: 'Công ty cấp quỹ', direction: 'in' },
  opening_cash: { label: 'Tiền bán hàng còn tồn trong két', direction: 'in' },
  other_in: { label: 'Thu khác', direction: 'in' },
  bank_deposit: { label: 'Nộp ngân hàng', direction: 'out' },
  other_out: { label: 'Chi khác', direction: 'out' },
} as const satisfies Record<string, { label: string; direction: FundDirection }>;
export type FundEntryType = keyof typeof FUND_ENTRY_TYPES;
/** Tờ tiền nhỏ nhất còn lưu hành — mọi số tiền mặt ghi sổ phải chia hết. */
export const CASH_STEP = 1000n;
export const DEFAULT_ALERT_AMOUNT = '20000000';
export const DEFAULT_ALERT_DAYS = 3;

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const day = (d: string) => { if (!DATE.test(d)) throw new FundRuleError('DATE_INVALID', `Ngày "${d}" không theo YYYY-MM-DD`); return Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)); };
const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const D = 86_400_000;
const big = (s: string | undefined) => (s ? BigInt(s.replace(/\.0+$/, '')) : 0n);

export const isFundEntryType = (t: string): t is FundEntryType => Object.prototype.hasOwnProperty.call(FUND_ENTRY_TYPES, t);

/** Kiểm một khoản ghi tay; trả số tiền chuẩn (chuỗi đồng). */
export function checkFundEntry(e: { type: string; amount: string; date: string; today: string }): string {
  if (!isFundEntryType(e.type)) throw new FundRuleError('ENTRY_TYPE_INVALID', `Loại khoản "${e.type}" không có trong danh mục`);
  if (!/^\d+$/.test(e.amount) || BigInt(e.amount) <= 0n) throw new FundRuleError('AMOUNT_INVALID', 'Số tiền phải là số nguyên đồng lớn hơn 0');
  if (BigInt(e.amount) % CASH_STEP !== 0n) throw new FundRuleError('AMOUNT_STEP', 'Tiền mặt phải chia hết cho 1.000 (không còn tờ nhỏ hơn)');
  if (day(e.date) > day(e.today)) throw new FundRuleError('FUTURE_DATE', 'Không ghi sổ cho ngày ở tương lai');
  return BigInt(e.amount).toString();
}

export interface ManualEntry { date: string; type: FundEntryType; amount: string }
export interface CashBookInput {
  from: string; to: string;
  /** Ngày mở sổ: số tự động (bán / hoàn tiền mặt) chỉ tính từ ngày này; null ⇒ chưa mở sổ, chỉ có ghi tay. */
  openDate: string | null;
  /** Mọi khoản ghi tay còn hiệu lực tới ngày `to` (kể cả trước `from`). */
  manual: readonly ManualEntry[];
  /** Tiền mặt bán / hoàn theo ngày (đã tính từ ngày mở sổ). */
  sales: Readonly<Record<string, string>>;
  refunds: Readonly<Record<string, string>>;
}
export interface CashBookRow { date: string; opening: string; cash_sale: string; manual_in: string; cash_refund: string; deposit: string; manual_out: string; closing: string }

export function cashBook(i: CashBookInput): { opening: string; closing: string; rows: CashBookRow[] } {
  const from = day(i.from), to = day(i.to);
  if (from > to) throw new FundRuleError('RANGE_INVALID', 'Từ ngày sau đến ngày');
  if (to - from > 366 * D) throw new FundRuleError('RANGE_TOO_LONG', 'Xem tối đa 366 ngày một lần');
  const open = i.openDate ? day(i.openDate) : Infinity;
  const auto = (m: Readonly<Record<string, string>>, d: number) => (d >= open ? big(m[iso(d)]) : 0n);
  const manualOn = (d: number) => {
    let inn = 0n, out = 0n, dep = 0n;
    for (const e of i.manual) {
      if (day(e.date) !== d) continue;
      const a = big(e.amount);
      if (e.type === 'bank_deposit') dep += a; else if (FUND_ENTRY_TYPES[e.type].direction === 'out') out += a; else inn += a;
    }
    return { inn, out, dep };
  };
  // số dư trước `from`: ghi tay từ đầu + tự động từ ngày mở sổ
  let bal = 0n;
  for (const e of i.manual) if (day(e.date) < from) bal += (FUND_ENTRY_TYPES[e.type].direction === 'in' ? 1n : -1n) * big(e.amount);
  for (const [m, sign] of [[i.sales, 1n], [i.refunds, -1n]] as const) {
    for (const [d, a] of Object.entries(m)) if (day(d) < from && day(d) >= open) bal += sign * big(a);
  }
  const opening = bal;
  const rows: CashBookRow[] = [];
  for (let d = from; d <= to; d += D) {
    const s = auto(i.sales, d), r = auto(i.refunds, d), m = manualOn(d);
    const start = bal;
    bal = start + s + m.inn - r - m.dep - m.out;
    if (s + r + m.dep + m.inn + m.out > 0n) {
      rows.push({ date: iso(d), opening: start.toString(), cash_sale: s.toString(), manual_in: m.inn.toString(), cash_refund: r.toString(),
        deposit: m.dep.toString(), manual_out: m.out.toString(), closing: bal.toString() });
    }
  }
  return { opening: opening.toString(), closing: bal.toString(), rows: rows.reverse() };
}

export type FundStatusCode = 'negative' | 'too_much' | 'stale' | 'good';
/** Tình trạng quỹ: âm ⇒ kiểm lại sổ; ≥ mốc tiền ⇒ nên nộp; ≥ số ngày từ lần nộp gần nhất ⇒ nhắc nộp; còn lại tốt. */
export function fundStatus(s: { balance: string; alertAmount: string; alertDays: number; lastDeposit: string | null; today: string }): { code: FundStatusCode; days?: number } {
  const b = big(s.balance);
  if (b < 0n) return { code: 'negative' };
  if (b >= big(s.alertAmount)) return { code: 'too_much' };
  if (s.lastDeposit) {
    const days = (day(s.today) - day(s.lastDeposit)) / D;
    if (days >= s.alertDays) return { code: 'stale', days };
  }
  return { code: 'good' };
}
