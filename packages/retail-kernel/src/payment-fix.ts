// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer kernel
// [2026-12-27 04:02 PM Johnny Chu - Chu Hoàng Anh] L2-HTT — sửa hình thức của một khoản đã thu (open-pos functions/ajax/class-tgs-pos-ajax-receipt-method.php:580-660): một hoặc nhiều hình thức, tổng đúng bằng khoản gốc.
import { DEBT_METHODS } from './collect-debt.js';
import { SCALE, toScaled } from './decimal.js';
import { SaleRuleError } from './quote.js';

const SALE_METHODS = ['TM', 'CK', 'QR', 'POS', 'VOUCHER'] as const;
export interface MethodLine { method: string; amount: string }

/** Kiểm bộ hình thức mới của khoản thu `amount`. Phiếu thu nợ chỉ nhận hình thức thu nợ. */
export function checkPaymentFix(kind: 'sale' | 'debt', amount: string, lines: readonly MethodLine[]): void {
  const allowed: readonly string[] = kind === 'sale' ? SALE_METHODS : DEBT_METHODS, seen = new Set<string>();
  let sum = 0n;
  for (const l of lines) {
    if (!allowed.includes(l.method)) throw new SaleRuleError('PAYMENT_METHOD', `Hình thức ${l.method} không dùng được cho khoản này`);
    if (seen.has(l.method)) throw new SaleRuleError('PAYMENT_METHOD', `Hình thức ${l.method} bị chọn hai lần`);
    seen.add(l.method);
    const a = toScaled(l.amount, SCALE.money);
    if (a <= 0n) throw new SaleRuleError('PAYMENT_AMOUNT', 'Mỗi hình thức phải có số tiền lớn hơn 0');
    sum += a;
  }
  if (sum !== toScaled(amount, SCALE.money)) throw new SaleRuleError('PAYMENT_SUM', `Tổng các hình thức phải đúng bằng số đã thu ${amount}`);
}
