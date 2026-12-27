// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// [2026-12-27 04:02 PM Johnny Chu - Chu Hoàng Anh] L2-HTT — vector sửa / chia hình thức của khoản đã thu (open-pos class-tgs-pos-ajax-receipt-method.php#split).
import { describe, expect, it } from 'vitest';
import { checkPaymentFix } from '../src/index.js';

const code = (f: () => unknown) => { try { f(); return ''; } catch (e) { return (e as { code: string }).code; } };
const L = (...x: [string, string][]) => x.map(([method, amount]) => ({ method, amount }));

describe('L2-HTT sửa hình thức', () => {
  it('đổi một hình thức hoặc chia nhiều hình thức, tổng đúng bằng khoản gốc', () => {
    expect(code(() => checkPaymentFix('sale', '100.00', L(['VOUCHER', '100'])))).toBe('');
    expect(code(() => checkPaymentFix('sale', '100', L(['TM', '30'], ['QR', '70'])))).toBe('');
    expect(code(() => checkPaymentFix('debt', '100', L(['TM', '30'], ['CK', '70'])))).toBe('');
  });
  it('lệch tổng, trùng, số 0, hình thức lạ, thu nợ bằng QR ⇒ từ chối', () => {
    for (const x of ['99', '101']) expect(code(() => checkPaymentFix('sale', '100', L(['TM', x])))).toBe('PAYMENT_SUM');
    expect(code(() => checkPaymentFix('sale', '100', []))).toBe('PAYMENT_SUM');
    expect(code(() => checkPaymentFix('sale', '100', L(['TM', '50'], ['TM', '50'])))).toBe('PAYMENT_METHOD');
    expect(code(() => checkPaymentFix('sale', '100', L(['TM', '100'], ['CK', '0'])))).toBe('PAYMENT_AMOUNT');
    expect(code(() => checkPaymentFix('sale', '100', L(['CONGNO', '100'])))).toBe('PAYMENT_METHOD');
    expect(code(() => checkPaymentFix('debt', '100', L(['QR', '100'])))).toBe('PAYMENT_METHOD');
  });
});
