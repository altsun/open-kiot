// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// [2026-12-27 03:30 PM Johnny Chu - Chu Hoàng Anh] L2-TNO — vector chia tiền thu nợ (open-ketoan modules/pos/api/debt.ts#allocate).
import { describe, expect, it } from 'vitest';
import { collectDebt, shiftNumbers } from '../src/index.js';

const orders = [{ ref: 'A', remaining: '100.00' }, { ref: 'B', remaining: '0' }, { ref: 'C', remaining: '250' }];
const code = (f: () => unknown) => { try { f(); return ''; } catch (e) { return (e as { code: string }).code; } };

describe('L2-TNO chia tiền thu nợ', () => {
  it('đơn cũ trước; hình thức sau nối tiếp chỗ hình thức trước dừng; tổng chia bằng đúng tiền thu', () => {
    expect(collectDebt(orders, [{ method: 'TM', amount: '100' }, { method: 'CK', amount: '30' }, { method: 'POS', amount: '220' }])).toEqual([
      { method: 'TM', amount: '100', allocations: [{ ref: 'A', amount: '100' }] },
      { method: 'CK', amount: '30', allocations: [{ ref: 'C', amount: '30' }] },
      { method: 'POS', amount: '220', allocations: [{ ref: 'C', amount: '220' }] }]);
    expect(collectDebt(orders, [{ method: 'TM', amount: '101' }])[0]!.allocations).toEqual([{ ref: 'A', amount: '100' }, { ref: 'C', amount: '1' }]);
  });
  it('chỉ một đơn; quá nợ, đơn hết nợ, không có tiền, hình thức lạ hoặc trùng ⇒ từ chối', () => {
    expect(collectDebt(orders, [{ method: 'TM', amount: '250' }], 'C')[0]!.allocations).toEqual([{ ref: 'C', amount: '250' }]);
    expect(code(() => collectDebt(orders, [{ method: 'TM', amount: '251' }], 'C'))).toBe('DEBT_OVER');
    expect(code(() => collectDebt(orders, [{ method: 'TM', amount: '351' }]))).toBe('DEBT_OVER');
    for (const t of ['B', 'X']) expect(code(() => collectDebt(orders, [{ method: 'TM', amount: '1' }], t))).toBe('DEBT_NONE');
    for (const a of ['0', '-5', '1.5']) expect(code(() => collectDebt(orders, [{ method: 'TM', amount: a }]))).toBe('PAYMENT_AMOUNT');
    expect(code(() => collectDebt(orders, []))).toBe('PAYMENT_AMOUNT');
    expect(code(() => collectDebt(orders, [{ method: 'QR', amount: '1' }]))).toBe('PAYMENT_METHOD');
    expect(code(() => collectDebt(orders, [{ method: 'TM', amount: '1' }, { method: 'TM', amount: '1' }]))).toBe('PAYMENT_METHOD');
  });
  it('ca: thu nợ tiền mặt vào két phải có, không vào doanh thu; hình thức khác chỉ hiện riêng', () => {
    expect(shiftNumbers({ openingCash: '10', sales: [], refunds: [{ method: 'TM', amount: '5' }], collections: [{ method: 'TM', amount: '20' }, { method: 'CK', amount: '70' }, { method: 'TM', amount: '30' }] }))
      .toMatchObject({ total: '0', cashSales: '0', byPayment: [], debtCollected: [{ method: 'CK', amount: '70' }, { method: 'TM', amount: '50' }], cashDebtCollected: '50', expectedCash: '55' });
  });
});
