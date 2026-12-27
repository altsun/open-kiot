// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer kernel
// [2026-12-27 11:05 AM Johnny Chu - Chu Hoàng Anh] L4-QUY — sổ quỹ két tiền mặt (thuần, không I/O).
//   Port open-pos@104b3075 functions/class-tgs-pos-cash-fund-service.php: entry_types (186), add_entry (299: > 0, chia hết 1.000, không ngày tương lai),
//   balance_before (718: ghi tay tính từ đầu, tự động chỉ từ ngày mở sổ), daily_book (790: bỏ ngày không phát sinh, mới nhất trước), fund_status (874).
// [2026-12-27 11:16 AM Johnny Chu - Chu Hoàng Anh] L4-QUY — theo đúng open-pos: gợi ý từng loại, khoảng ngược kéo "từ" về "đến" (get_state:938), không giới hạn độ dài khoảng,
//   chữ tình trạng quỹ (fund_status:874), tiền ra két theo phiếu chuyển tiền (voucher_daily:688) vào cột nộp, chỉ từ ngày mở sổ.
// [2026-12-27 11:36 AM Johnny Chu - Chu Hoàng Anh] L4-CHUYEN-TIEN — tiền mặt nhận từ phiếu chuyển tiền đã được Kế toán xác nhận vào cột thu tay (ketoanQuy.ts:52 manual_in = otherIn + transferIn);
//   kiểm phiếu chuyển tiền (quy.ts:116 transferProblem), ca theo giờ < 14h (ketoanQuy.ts:176), diễn giải mặc định (quy.ts:108).
//   Tiền là chuỗi số nguyên đồng (bigint), không float. Nộp ngân hàng ghi tay vào cột "nộp ngân hàng", không gộp vào chi khác.

import { fromScaled, SCALE, toScaled } from './decimal.js';

export class FundRuleError extends Error {
  constructor(readonly code: string, message: string) { super(message); this.name = 'FundRuleError'; }
}

export type FundDirection = 'in' | 'out';
export const FUND_ENTRY_TYPES = {
  company_float: { label: 'Công ty cấp quỹ', direction: 'in', hint: 'Tiền mặt công ty giao cho shop giữ để thối khách.' },
  opening_cash: { label: 'Tiền bán hàng còn tồn trong két', direction: 'in', hint: 'Tiền bán các NGÀY TRƯỚC chưa nộp, đang nằm trong két. Đừng nhập doanh thu hôm nay — hệ thống tự cộng.' },
  other_in: { label: 'Thu khác', direction: 'in', hint: 'Khoản tiền mặt khác đưa vào két.' },
  bank_deposit: { label: 'Nộp ngân hàng', direction: 'out', hint: 'Chỉ nhập tay khi KHÔNG tạo phiếu Chuyển quỹ. Có phiếu rồi thì hệ thống đã tự trừ.' },
  other_out: { label: 'Chi khác', direction: 'out', hint: 'Khoản tiền mặt lấy ra khỏi két vì việc khác.' },
} as const satisfies Record<string, { label: string; direction: FundDirection; hint: string }>;
export type FundEntryType = keyof typeof FUND_ENTRY_TYPES;
/** Tờ tiền nhỏ nhất còn lưu hành — mọi số tiền mặt ghi sổ phải chia hết. */
export const CASH_STEP = 1000n;
export const DEFAULT_ALERT_AMOUNT = '20000000';
export const DEFAULT_ALERT_DAYS = 3;

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const day = (d: string) => {
  const ms = DATE.test(d) ? Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)) : NaN;
  if (Number.isNaN(ms) || iso(ms) !== d) throw new FundRuleError('DATE_INVALID', `Ngày "${d}" không có trong lịch (YYYY-MM-DD)`);
  return ms;
};
const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const D = 86_400_000;
const big = (s: string) => toScaled(s, SCALE.money);
const out = (v: bigint) => fromScaled(v, SCALE.money);

export const isFundEntryType = (t: string): t is FundEntryType => Object.prototype.hasOwnProperty.call(FUND_ENTRY_TYPES, t);

/** Kiểm một khoản ghi tay; trả số tiền chuẩn (chuỗi đồng). */
export function checkFundEntry(e: { type: string; amount: string; date: string; today: string }): string {
  if (!isFundEntryType(e.type)) throw new FundRuleError('ENTRY_TYPE_INVALID', `Loại khoản "${e.type}" không có trong danh mục`);
  if (!/^\d+$/.test(e.amount) || BigInt(e.amount) <= 0n) throw new FundRuleError('AMOUNT_INVALID', 'Số tiền phải là số nguyên đồng lớn hơn 0');
  if (BigInt(e.amount) % CASH_STEP !== 0n) throw new FundRuleError('AMOUNT_STEP', 'Tiền mặt phải chia hết cho 1.000 (không còn tờ nhỏ hơn)');
  if (day(e.date) > day(e.today)) throw new FundRuleError('FUTURE_DATE', 'Không ghi sổ cho ngày ở tương lai');
  return BigInt(e.amount).toString();
}

/** Khoảng xem sổ: rỗng ⇒ 30 ngày tới hôm nay; "đến" quá hôm nay ⇒ hôm nay; "từ" sau "đến" ⇒ kéo về "đến". */
export function fundRange(from: string | undefined, to: string | undefined, today: string): { from: string; to: string } {
  const end = to && day(to) <= day(today) ? to : today;
  const start = from ?? iso(day(end) - 29 * D);
  return { from: day(start) > day(end) ? end : start, to: end };
}

export interface ManualEntry { date: string; type: FundEntryType; amount: string }
type Daily = Readonly<Record<string, string>>;
export interface CashBookInput {
  from: string; to: string;
  /** Ngày mở sổ: số tự động (bán / hoàn / phiếu chuyển tiền mặt) chỉ tính từ ngày này. */
  openDate: string;
  /** Khoản ghi tay còn hiệu lực (kể cả trước `from`; sau `to` bị bỏ qua). */
  manual: readonly ManualEntry[];
  sales: Daily; refunds: Daily;
  /** Phiếu chuyển tiền rút từ két, theo ngày. */
  vouchers: Daily;
  /** Tiền mặt nhận từ chi nhánh khác, phiếu đã được Kế toán xác nhận, theo ngày phiếu. */
  received?: Daily;
}
export interface CashBookRow { date: string; opening: string; cash_sale: string; manual_in: string; cash_refund: string; deposit: string; manual_out: string; closing: string }

export function cashBook(i: CashBookInput): { opening: string; closing: string; rows: CashBookRow[] } {
  const from = day(i.from), to = day(i.to), open = day(i.openDate);
  if (from > to) throw new FundRuleError('RANGE_INVALID', 'Từ ngày sau đến ngày');
  interface Acc { sale: bigint; inn: bigint; refund: bigint; dep: bigint; out: bigint }
  const days = new Map<number, Acc>();
  const add = (d: number, k: keyof Acc, a: bigint) => {
    if (d > to) return;
    const x = days.get(d) ?? { sale: 0n, inn: 0n, refund: 0n, dep: 0n, out: 0n };
    x[k] += a;
    days.set(d, x);
  };
  // ghi tay tính từ đầu; tự động chỉ từ ngày mở sổ
  for (const e of i.manual) add(day(e.date), e.type === 'bank_deposit' ? 'dep' : FUND_ENTRY_TYPES[e.type].direction === 'out' ? 'out' : 'inn', big(e.amount));
  for (const [m, k] of [[i.sales, 'sale'], [i.refunds, 'refund'], [i.vouchers, 'dep'], [i.received ?? {}, 'inn']] as const) {
    for (const [d, a] of Object.entries(m)) if (day(d) >= open) add(day(d), k, big(a));
  }
  let bal = 0n, opening = 0n;
  const rows: CashBookRow[] = [];
  for (const [d, x] of [...days].sort((p, q) => p[0] - q[0])) {
    const start = bal;
    bal = start + x.sale + x.inn - x.refund - x.dep - x.out;
    if (d < from) { opening = bal; continue; }
    if (x.sale + x.inn + x.refund + x.dep + x.out > 0n) {
      rows.push({ date: iso(d), opening: out(start), cash_sale: out(x.sale), manual_in: out(x.inn), cash_refund: out(x.refund),
        deposit: out(x.dep), manual_out: out(x.out), closing: out(bal) });
    }
  }
  return { opening: out(opening), closing: out(bal), rows: rows.reverse() };
}

export type FundStatusCode = 'negative' | 'too_much' | 'stale' | 'good';
export interface FundStatus { code: FundStatusCode; label: string; note: string; tone: 'danger' | 'warning' | 'good'; days?: number }
const dots = (v: bigint) => out(v).replace(/\B(?=(\d{3})+$)/g, '.');
/** Tình trạng quỹ: âm ⇒ kiểm lại sổ; ≥ mốc tiền ⇒ nên nộp; ≥ số ngày từ lần nộp gần nhất ⇒ nhắc nộp; còn lại tốt. */
export function fundStatus(s: { balance: string; alertAmount: string; alertDays: number; lastDeposit: string | null; today: string }): FundStatus {
  const b = big(s.balance), mark = big(s.alertAmount);
  if (b < 0n) {
    return { code: 'negative', tone: 'danger', label: 'Quỹ đang âm — kiểm tra lại sổ',
      note: 'Số dư âm nghĩa là có khoản đã chi nhưng chưa ghi nguồn tiền vào. Xem lại các bút toán gần đây.' };
  }
  if (b >= mark) {
    return { code: 'too_much', tone: 'warning', label: 'Giữ nhiều tiền mặt — nên nộp ngân hàng',
      note: `Trong két đang trên ${dots(mark)}đ. Gom lại và tạo phiếu chuyển quỹ cho an toàn.` };
  }
  if (s.lastDeposit) {
    const days = (day(s.today) - day(s.lastDeposit)) / D;
    if (days >= s.alertDays) {
      return { code: 'stale', tone: 'warning', days, label: `Đã ${days} ngày chưa nộp ngân hàng`,
        note: `Lần nộp gần nhất: ${s.lastDeposit.split('-').reverse().join('/')}. Nên đi nộp để tiền không dồn trong két.` };
    }
  }
  return { code: 'good', tone: 'good', label: 'Quỹ đang ở trạng thái tốt', note: 'Số dư khớp sổ và tiền mặt không bị dồn quá lâu trong két.' };
}

// ---- phiếu chuyển tiền / nộp ngân hàng ----
export const TRANSFER_SHIFTS = ['Ca 1', 'Ca 2'] as const;
export const DEFAULT_REASON = 'CPCT', DEFAULT_RECV_REASON = 'TPCT';
/** Ca theo giờ Việt Nam: trước 14h là ca 1. */
export const transferShift = (hour: number): (typeof TRANSFER_SHIFTS)[number] => (hour < 14 ? 'Ca 1' : 'Ca 2');
export const defaultTransferNote = (b: { code: string; name: string }, date: string) => `${b.code} ${b.name} nộp tiền doanh số ngày ${date.split('-').reverse().join('/')}`;
/** Kiểm phiếu; trả số tiền chuẩn. Không áp bước 1.000 (chuyển khoản có thể lẻ). */
export function checkCashTransfer(t: { from: string; to: string; amount: string }): string {
  if (!t.from) throw new FundRuleError('FROM_REQUIRED', 'Chọn chi nhánh gửi trong danh sách.');
  if (!t.to) throw new FundRuleError('TO_REQUIRED', 'Chọn chi nhánh nhận trong danh sách.');
  if (t.from.toUpperCase() === t.to.toUpperCase()) throw new FundRuleError('SAME_BRANCH', 'Chi nhánh gửi và nhận trùng nhau.');
  if (!/^\d{1,15}$/.test(t.amount) || BigInt(t.amount) <= 0n) throw new FundRuleError('AMOUNT_INVALID', 'Nhập số tiền hợp lệ.');
  return BigInt(t.amount).toString();
}
