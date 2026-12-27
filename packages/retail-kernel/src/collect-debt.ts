// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer kernel
// [2026-12-27 03:30 PM Johnny Chu - Chu Hoàng Anh] L2-TNO — thu nợ khách tại quầy (open-ketoan@e387cf7f4:modules/pos/api/debt.ts:98-176): chia vào đơn cũ trước, hoặc chỉ một đơn; không thu quá phần còn nợ.
import { SCALE, fromScaled, toScaled } from './decimal.js';
import { SaleRuleError } from './quote.js';

/** Hình thức thu nợ: tiền mặt, chuyển khoản, thẻ (debt.ts:115). */
export const DEBT_METHODS = ['TM', 'CK', 'POS'] as const;
export interface DebtOrder { ref: string; remaining: string }
export interface DebtReceipt { method: string; amount: string; allocations: { ref: string; amount: string }[] }

/** `orders` xếp cũ trước. `target` có thì chỉ trừ vào đơn đó. Mỗi hình thức thành một phiếu thu, chia tiếp từ chỗ phiếu trước dừng. */
export function collectDebt(orders: readonly DebtOrder[], payments: readonly { method: string; amount: string }[], target?: string): DebtReceipt[] {
  const open = orders.filter((o) => target === undefined || o.ref === target).map((o) => ({ ref: o.ref, left: toScaled(o.remaining, SCALE.money) })).filter((o) => o.left > 0n);
  const owed = open.reduce((s, o) => s + o.left, 0n);
  if (owed === 0n) throw new SaleRuleError('DEBT_NONE', target === undefined ? 'Khách không còn nợ' : 'Đơn không còn nợ');
  const seen = new Set<string>();
  let sum = 0n;
  const parts = payments.map((p) => {
    if (!(DEBT_METHODS as readonly string[]).includes(p.method) || seen.has(p.method)) throw new SaleRuleError('PAYMENT_METHOD', 'Thu nợ bằng tiền mặt, chuyển khoản hoặc thẻ, mỗi hình thức một dòng');
    seen.add(p.method);
    const left = toScaled(p.amount, SCALE.money);
    if (left <= 0n || left % 100n !== 0n) throw new SaleRuleError('PAYMENT_AMOUNT', 'Số tiền thu phải là số đồng nguyên lớn hơn 0');
    sum += left;
    return { method: p.method, amount: left };
  });
  if (!parts.length) throw new SaleRuleError('PAYMENT_AMOUNT', 'Chưa nhập tiền thu');
  if (sum > owed) throw new SaleRuleError('DEBT_OVER', `Thu ${fromScaled(sum, SCALE.money)} lớn hơn số còn nợ ${fromScaled(owed, SCALE.money)}`);
  let i = 0;
  return parts.map(({ method, amount }) => {
    const allocations: { ref: string; amount: string }[] = [];
    for (let need = amount; need > 0n; ) {
      const o = open[i]!, take = need < o.left ? need : o.left;
      allocations.push({ ref: o.ref, amount: fromScaled(take, SCALE.money) });
      o.left -= take; need -= take;
      if (o.left === 0n) i += 1;
    }
    return { method, amount: fromScaled(amount, SCALE.money), allocations };
  });
}
