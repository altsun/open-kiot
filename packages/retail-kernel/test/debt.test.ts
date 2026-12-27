// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer kernel
// [2026-12-27 11:19 AM Johnny Chu - Chu Hoàng Anh] L2-NO — bán ghi nợ: vector port từ open-ketoan@e387cf7f4:modules/pos/test/nt-bh-108-cong-no.test.ts:6-23 và luật ở modules/pos/api/domain/order.ts:368-396, 422-426;
//   bất biến kiểm bằng dữ liệu sinh (hạt giống cố định): đã thu + còn nợ = tổng đơn, két không nhận phần nợ.
import { describe, expect, it } from 'vitest';
import { normalizePhone, quoteSale, resolveBuyer, SaleRuleError, settlePayments, shiftNumbers, toScaled, WALK_IN, type SaleItem } from '../src/index.js';

const code = (fn: () => unknown) => { try { fn(); } catch (e) { return e instanceof SaleRuleError ? e.code : String(e); } return 'none'; };
/** Bộ sinh số giả ngẫu nhiên có hạt giống: chạy lại ra đúng dãy cũ. */
const rng = (seed: number) => () => { seed = (seed * 48271) % 2147483647; return seed; };

describe('L2-NO settlePayments có ghi nợ', () => {
  it('trả một phần: 200.000 tiền mặt + nợ 460.000 = 660.000', () => {
    expect(settlePayments('660000', [{ method: 'TM', amount: '200000', tendered: '200000' }], '460000')).toEqual({ paidTotal: '200000', debt: '460000', change: '0', paymentStatus: 'partially_paid' });
  });
  it('nợ hết: không khoản thu nào, trạng thái unpaid', () => {
    expect(settlePayments('660000', [], '660000')).toEqual({ paidTotal: '0', debt: '660000', change: '0', paymentStatus: 'unpaid' });
  });
  it('sai thì từ chối: nợ quá tổng, thu + nợ lệch tổng, nợ mà có tiền thối, CONGNO làm hình thức thu, lặp hình thức, quá số lẻ', () => {
    expect(code(() => settlePayments('100', [], '101'))).toBe('DEBT_MISMATCH');
    expect(code(() => settlePayments('100', [{ method: 'TM', amount: '50' }], '49'))).toBe('PAYMENT_MISMATCH');
    expect(code(() => settlePayments('100', [{ method: 'TM', amount: '50' }], '51'))).toBe('PAYMENT_MISMATCH'); // thu thừa cũng từ chối
    expect(code(() => settlePayments('100', [{ method: 'TM', amount: '50', tendered: '60' }], '50'))).toBe('DEBT_MISMATCH');
    expect(code(() => settlePayments('100', [{ method: 'CONGNO', amount: '100' }]))).toBe('PAYMENT_METHOD_INVALID');
    expect(code(() => settlePayments('100', [{ method: 'TM', amount: '50' }, { method: 'TM', amount: '50' }]))).toBe('PAYMENT_METHOD_DUPLICATE');
    expect(code(() => settlePayments('100', [{ method: 'TM', amount: '99.999' }]))).toBe('PAYMENT_AMOUNT_INVALID');
  });
  it('bất biến (500 đơn sinh): nhận ⇒ đã thu + nợ = tổng và trạng thái đúng; lệch dù 1 xu ⇒ từ chối', () => {
    const r = rng(20261227);
    for (let i = 0; i < 500; i++) {
      const parts = ['TM', 'QR', 'CK'].slice(0, r() % 4).map((method) => ({ method, amount: String(1 + (r() % 5_000_000)) }));
      const debt = BigInt(r() % 3 === 0 ? 0 : r() % 5_000_000);
      const paid = parts.reduce((t, p) => t + BigInt(p.amount), 0n);
      const s = settlePayments((paid + debt).toString(), parts, debt.toString());
      expect(toScaled(s.paidTotal, 2) + toScaled(s.debt, 2)).toBe((paid + debt) * 100n);
      expect(s.paymentStatus).toBe(debt === 0n ? 'paid' : paid > 0n ? 'partially_paid' : 'unpaid');
      expect(code(() => settlePayments(`${paid + debt}.01`, parts, debt.toString()))).toBe('PAYMENT_MISMATCH');
    }
  });
});

describe('L2-NO khách của đơn', () => {
  const LAN = { code: 'KH01', name: 'Chị Lan', phone: '0909000001' };
  it('SĐT về dạng 0…: +84, dấu cách, dấu chấm', () => {
    for (const p of ['0909000001', '+84 909 000 001', '84909000001', '0909.000.001', '0909-000-001', '84 909-000-001']) expect(normalizePhone(p)).toBe('0909000001');
  });
  it('khách lẻ nhập tên + SĐT ⇒ khách mã = SĐT; không nhập ⇒ vẫn là khách lẻ', () => {
    expect(resolveBuyer({ name: 'Chị Lan', phone: '+84909000001', debt: '460000' }, null)).toEqual({ code: '0909000001', name: 'Chị Lan', phone: '0909000001' });
    expect(resolveBuyer({ debt: '0' }, null)).toEqual({ code: WALK_IN, name: '', phone: '' });
  });
  it('khách trong danh mục đủ tên + SĐT thì nợ được, không phải nhập lại', () => {
    expect(resolveBuyer({ code: 'KH01', debt: '1' }, LAN)).toEqual(LAN);
  });
  it('nợ mà thiếu người nợ ⇒ từ chối: khách lẻ vô danh, thiếu tên, SĐT sai, mã không có trong danh mục, khách danh mục thiếu SĐT', () => {
    expect(code(() => resolveBuyer({ debt: '1' }, null))).toBe('DEBT_NEED_CUSTOMER');
    expect(code(() => resolveBuyer({ code: WALK_IN, name: 'Chị Lan', debt: '1' }, null))).toBe('DEBT_NEED_CUSTOMER');
    expect(code(() => resolveBuyer({ phone: '0909000001', debt: '1' }, null))).toBe('MISSING_NAME');
    expect(code(() => resolveBuyer({ name: 'Chị Lan', phone: '12345', debt: '1' }, null))).toBe('BAD_PHONE');
    expect(code(() => resolveBuyer({ code: 'LA', name: 'Chị Lan', phone: '0909000001', debt: '1' }, null))).toBe('UNKNOWN_CUSTOMER');
    expect(code(() => resolveBuyer({ code: 'KH01', debt: '1' }, { ...LAN, phone: '' }))).toBe('DEBT_NEED_CUSTOMER');
  });
});

describe('L2-NO ca bán và dòng hàng', () => {
  it('phần nợ không vào két: đơn 660.000 nợ 460.000 + đơn 330.000 ⇒ két thêm 530.000', () => {
    const n = shiftNumbers({ openingCash: '1000000', sales: [
      { status: 'confirmed', total: '660000', debt: '460000', payments: [{ method: 'TM', amount: '200000' }] },
      { status: 'confirmed', total: '330000', debt: '0', payments: [{ method: 'TM', amount: '330000' }] },
      { status: 'voided', total: '50000', debt: '50000', payments: [] },
    ] });
    expect(n).toMatchObject({ cashSales: '530000', debtSales: '460000', debtOrderCount: 1, expectedCash: '1530000', total: '990000' });
  });
  it('giảm quá tiền dòng, số lượng quá 4 số lẻ ⇒ lỗi luật bán đúng dòng, không phải lỗi máy chủ', () => {
    const item: SaleItem = { itemId: '01JDZ5K8Q2V3X4Y5Z6A7B8C9D0', sku: 'A', name: 'A', taxCode: 'R08', isMain: false, units: [{ unit: 'Lon', ratio: '1' }], shopPrices: { Lon: '1000' }, companyPrices: {} };
    const q = (l: object) => code(() => quoteSale([{ lineKey: '1', itemId: item.itemId, qty: '1', ...l }], new Map([[item.itemId, item]])));
    expect(q({ discountGross: '1001' })).toBe('LINE_AMOUNT_INVALID');
    expect(q({ qty: '0.00001' })).toBe('QTY_INVALID');
  });
});
