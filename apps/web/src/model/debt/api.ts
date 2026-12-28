// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 04:18 PM Johnny Chu - Chu Hoàng Anh] L2-MAN-TIEN — hợp đồng thu nợ đơn (kiot.debt.collect) và sửa hình thức khoản đã thu (kiot.payment.fix-method); phần tính trên màn chỉ để hiện, máy chủ kiểm lại.
import type { PaperPaid } from '../sale/vouchers';
import type { KeyedCall } from '../http';
import { minus, readMoney, sign, sum, type Fmt } from '../sale/money';

export interface PaidLine { method: string; amount: string; origin_id: string; voucher?: PaperPaid }
export interface Collection extends PaidLine { receipt_no: string; reference: string; note: string; created_by_name: string; created_at: string }
export interface PaymentEdit { origin_id: string; before: MethodAmount[]; after: MethodAmount[]; reason: string; created_by_name: string; created_at: string }
export interface MethodAmount { method: string; amount: string; voucher?: PaperPaid }
/** Phần thêm vào chi tiết đơn (kiot.sale.get). */
export interface DebtPart { debt_collected: string; debt_remaining: string; collections: Collection[]; payment_edits: PaymentEdit[] }

export const DEBT_METHODS = ['TM', 'CK', 'POS'] as const;
export const FIX_METHODS = ['TM', 'CK', 'QR', 'POS', 'VOUCHER'] as const;

export interface CollectBody { quay: string; partner_code: string; sale_id: string; payments: { method: string; amount: string; reference?: string }[]; note?: string }
export const debtApi = (call: KeyedCall) => ({
  collect: (body: CollectBody, key: string): Promise<{ collected: string }> => call('kiot.debt.collect', { ...body }, { key, timeoutMs: 20_000 }),
  fix: (origin_id: string, lines: MethodAmount[], reason: string, key: string): Promise<unknown> => call('kiot.payment.fix-method', { origin_id, lines, ...(reason ? { reason } : {}) }, { key, timeoutMs: 20_000 }),
});
export type DebtApi = ReturnType<typeof debtApi>;

/** Số tiền thu nợ thu ngân gõ: để trống = toàn bộ số còn nợ. */
export function readCollect(text: string, remaining: string, f: Fmt = {}): { amount: string } | { issue: 'bad' | 'zero' | 'over' } {
  const amount = text.trim() === '' ? remaining : readMoney(text, f);
  if (amount === null || !/^\d+$/.test(amount)) return { issue: 'bad' };
  if (sign(amount) <= 0) return { issue: 'zero' };
  return sign(minus(amount, remaining)) > 0 ? { issue: 'over' } : { amount };
}

export interface OriginPart { origin_id: string; lines: MethodAmount[]; total: string }
/** Gộp các phần đã chia về từng khoản thu gốc, giữ thứ tự. */
export function byOrigin(lines: readonly PaidLine[]): OriginPart[] {
  const out: OriginPart[] = [];
  for (const { origin_id, method, amount, voucher } of lines) {
    let p = out.find((x) => x.origin_id === origin_id);
    if (!p) out.push(p = { origin_id, lines: [], total: '0' });
    p.lines.push({ method, amount, ...(voucher ? { voucher } : {}) });
    p.total = sum([p.total, amount]);
  }
  return out;
}

export interface FixRow { method: string; text: string }
/** Bộ hình thức mới: đủ số, không trùng, tổng đúng bằng số đã thu; `left` = phần còn phải chia. */
export function readFix(rows: readonly FixRow[], total: string, f: Fmt = {}): { lines: MethodAmount[]; left: string; issue: null | 'bad' | 'same' | 'left' } {
  const read = rows.map((r) => ({ method: r.method, amount: readMoney(r.text, f) })), lines = read.map((r) => ({ method: r.method, amount: r.amount ?? '0' }));
  const left = minus(total, sum(lines.map((l) => l.amount)));
  const bad = read.some((r) => r.amount === null || !/^\d+$/.test(r.amount) || sign(r.amount) <= 0);
  return { lines, left, issue: bad ? 'bad' : new Set(rows.map((r) => r.method)).size !== rows.length ? 'same' : sign(left) !== 0 ? 'left' : null };
}
