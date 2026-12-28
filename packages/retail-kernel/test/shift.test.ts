// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// [2026-12-27 10:00 AM Johnny Chu - Chu Hoàng Anh] POS-CA — vector số liệu ca, đếm két (cùng open-ketoan shiftNumbers, open-pos cashCount).
import { describe, expect, it } from 'vitest';
import { DENOMS, cashCountTotal, cashDifference, shiftNumbers, ShiftRuleError } from '../src/index.js';

describe('POS-CA đếm két theo mệnh giá', () => {
  it('mệnh giá đúng bảng của open-pos (500k…1k)', () => {
    expect(DENOMS).toEqual([500000, 200000, 100000, 50000, 20000, 10000, 5000, 2000, 1000]);
  });
  it('Σ mệnh giá × số tờ + tiền lẻ khác', () => {
    expect(cashCountTotal([{ denom: 500000, qty: 2 }, { denom: 10000, qty: 3 }], '500')).toBe('1030500');
    expect(cashCountTotal([], '0')).toBe('0');
  });
  it('mệnh giá lạ, ghi trùng, số tờ âm / lẻ ⇒ CASH_COUNT_INVALID', () => {
    expect(() => cashCountTotal([{ denom: 300000, qty: 1 }])).toThrow(ShiftRuleError);
    expect(() => cashCountTotal([{ denom: 1000, qty: 1 }, { denom: 1000, qty: 2 }])).toThrow(/hai lần/);
    expect(() => cashCountTotal([{ denom: 1000, qty: -1 }])).toThrow(/không âm/);
    expect(() => cashCountTotal([{ denom: 1000, qty: 1.5 }])).toThrow(/không âm/);
  });
});

describe('POS-CA số liệu ca', () => {
  const sales = [
    { status: 'confirmed', total: '430000.00', payments: [{ method: 'TM', amount: '230000.00' }, { method: 'QR', amount: '200000.00' }] },
    { status: 'confirmed', total: '50000', payments: [{ method: 'TM', amount: '50000' }] },
    { status: 'voided', total: '99000', payments: [{ method: 'TM', amount: '99000' }] },
  ];
  it('két phải có = đầu ca + tiền mặt bán − tiền mặt hoàn; đơn huỷ không tính', () => {
    const n = shiftNumbers({ openingCash: '1000000', sales, refunds: [{ method: 'TM', amount: '20000' }, { method: 'QR', amount: '5000' }] });
    expect(n).toMatchObject({ orderCount: 2, total: '480000', cashSales: '280000', returnCount: 2, cashRefunds: '20000', expectedCash: '1260000' });
    expect(n.byPayment).toEqual([{ method: 'TM', amount: '280000' }, { method: 'QR', amount: '200000' }]);
  });
  it('ca chưa bán gì: phải có = đầu ca', () => {
    expect(shiftNumbers({ openingCash: '500000', sales: [] })).toMatchObject({ orderCount: 0, total: '0', expectedCash: '500000' });
  });
  it('chênh lệch = đếm được − phải có (âm = thiếu)', () => {
    expect(cashDifference('1250000', '1260000.00')).toBe('-10000');
    expect(cashDifference('1260000', '1260000')).toBe('0');
  });
});

// [2026-12-28 06:03 PM Johnny Chu - Chu Hoàng Anh] L3-CA-CHUYEN-TIEN — NT-BH-123 (open-ketoan@e387cf7f4:modules/pos/api/domain/shifts.ts:113)
it('tiền mặt chuyển khỏi két trong ca trừ vào két phải có, không đụng doanh thu', () => {
  const n = shiftNumbers({ openingCash: '5000000', sales: [{ status: 'confirmed', total: '300000', payments: [{ method: 'TM', amount: '300000' }] }], transfersOut: [{ amount: '4000000' }, { amount: '1000000.00' }] });
  expect([n.total, n.cashTransferOut, n.expectedCash]).toEqual(['300000', '5000000', '300000']);
  expect(shiftNumbers({ openingCash: '100', sales: [] }).cashTransferOut).toBe('0');
});

// [2026-12-28 01:55 AM Johnny Chu - Chu Hoàng Anh] L2-SHIP
describe('tiền ship thu hộ trong ca', () => {
  it('vào két và hình thức thu, không vào doanh thu; đơn huỷ, đơn chờ không tính', () => {
    const d = (status: string) => ({ status, total: '100000', payments: [{ method: 'CK', amount: '100000' }], ship: [{ method: 'TM', amount: '20000' }, { method: 'CK', amount: '10000' }] });
    const n = shiftNumbers({ openingCash: '500000', sales: [d('completed'), d('voided'), d('awaiting_payment')] });
    expect([n.total, n.byPayment, n.cashSales, n.expectedCash, n.shipCollected]).toEqual(['100000', [{ method: 'CK', amount: '110000' }, { method: 'TM', amount: '20000' }], '20000', '520000', '30000']);
  });
});
