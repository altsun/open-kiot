// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer kernel
// [2026-12-27 11:40 AM Johnny Chu - Chu Hoàng Anh] L2-DH — tiền đổi hàng. Vector: open-pos@104b3075:react/src/features/checkout/exchangeDebt.test.ts (đổi hộp 300k lấy hộp 500k) và
//   open-ketoan@e387cf7f4:apps/api/test/nt-bh-005-pos-hoan-doi.test.ts (trả 324.000, đơn mới 430.000, thu 106.000). Bất biến kiểm bằng dữ liệu sinh, hạt giống cố định.
import { describe, expect, it } from 'vitest';
import { computeReturn, SaleRuleError, settleExchange, shiftNumbers, toScaled, type SoldLine } from '../src/index.js';

const code = (fn: () => unknown) => { try { fn(); } catch (e) { return e instanceof SaleRuleError ? e.code : String(e); } return 'none'; };
const rng = (seed: number) => () => { seed = (seed * 48271) % 2147483647; return seed; };
const TM = (amount: string, tendered?: string) => ({ method: 'TM', amount, ...(tendered ? { tendered } : {}) });

describe('L2-DH settleExchange', () => {
  it('vector open-pos: 300k → 500k, đưa 100k nợ 100k; nợ hết phần chênh; đưa 250k thối 50k', () => {
    expect(settleExchange('500000', '300000', [TM('100000')], '100000')).toEqual({ offset: '300000', paidTotal: '100000', debt: '100000', change: '0', paymentStatus: 'partially_paid' });
    expect(settleExchange('500000', '300000', [], '200000')).toEqual({ offset: '300000', paidTotal: '0', debt: '200000', change: '0', paymentStatus: 'partially_paid' });
    expect(settleExchange('500000', '300000', [TM('200000', '250000')])).toEqual({ offset: '300000', paidTotal: '200000', debt: '0', change: '50000', paymentStatus: 'paid' });
  });
  it('vector open-ketoan: trả 324.000, đơn mới 430.000, thu thêm 106.000; bằng giá thì không thu gì', () => {
    expect(settleExchange('430000', '324000', [TM('106000')])).toMatchObject({ offset: '324000', paidTotal: '106000', paymentStatus: 'paid' });
    expect(settleExchange('324000', '324000', [])).toMatchObject({ offset: '324000', paidTotal: '0', debt: '0', paymentStatus: 'paid' });
  });
  it('từ chối: đơn mới thấp hơn, thu lệch phần chênh, chỉ trả bằng QR, tự gửi khoản đối trừ', () => {
    expect(code(() => settleExchange('215000', '324000', []))).toBe('EXCHANGE_LOWER');
    expect(code(() => settleExchange('430000', '324000', [TM('430000')]))).toBe('PAYMENT_MISMATCH');
    expect(code(() => settleExchange('430000', '324000', []))).toBe('PAYMENT_MISMATCH');
    expect(code(() => settleExchange('430000', '324000', [{ method: 'QR', amount: '106000' }]))).toBe('EXCHANGE_NO_QR');
    expect(code(() => settleExchange('430000', '324000', [{ method: 'DOI_TRU', amount: '324000' }, TM('106000')]))).toBe('PAYMENT_METHOD_INVALID');
  });
  it('chia nhiều hình thức có phần QR thì được (POS chỉ chặn trả hết bằng QR)', () => {
    expect(settleExchange('430000', '324000', [TM('6000'), { method: 'QR', amount: '100000' }]).paidTotal).toBe('106000');
  });
  it('bất biến (500 lần đổi sinh): đối trừ + đã thu + nợ = tổng đơn mới; tổng các lần đối trừ của một dòng không vượt tiền dòng', () => {
    const r = rng(27122026);
    for (let i = 0; i < 500; i++) {
      const sold = 1 + (r() % 7), gross = 1 + (r() % 3_000_000), net = Math.floor(gross / 2);
      const line: SoldLine = { lineKey: '1', itemId: 'A', qty: String(sold), gross: String(gross), net: String(net), tax: String(gross - net), taxRate: '8', isGift: false };
      let left = sold, qty = 0n, refund = 0n, back = 0n;
      while (left > 0) {
        const q = 1 + (r() % left);
        const ret = computeReturn({ lines: [line], done: new Map([['1', { qty: String(qty), refund: String(refund), net: String(back) }]]), request: [{ lineKey: '1', qty: String(q) }],
          reason: 'đổi', businessDate: '2026-12-27', today: '2026-12-27', days: 3, approved: false });
        const more = BigInt(r() % 500_000), debt = more === 0n ? 0n : BigInt(r()) % (more + 1n), total = BigInt(ret.refund) + more;
        const s = settleExchange(total.toString(), ret.refund, more > debt ? [TM((more - debt).toString())] : [], debt.toString());
        expect(toScaled(s.offset, 2) + toScaled(s.paidTotal, 2) + toScaled(s.debt, 2)).toBe(total * 100n);
        left -= q; qty += BigInt(q); refund += BigInt(ret.refund); back += BigInt(ret.net);
        expect(refund <= BigInt(gross)).toBe(true);
      }
      expect(refund).toBe(BigInt(gross)); // đổi hết dòng thì đối trừ đúng bằng tiền dòng
    }
  });
  it('ca: phiếu trả của đổi hàng không phải tiền chi ra khỏi két', () => {
    expect(shiftNumbers({ openingCash: '1000000', sales: [{ status: 'confirmed', total: '430000', payments: [TM('106000')] }], refunds: [{ method: 'DOI_TRU', amount: '324000' }] }))
      .toMatchObject({ cashSales: '106000', cashRefunds: '0', expectedCash: '1106000', returnCount: 1 });
  });
});
