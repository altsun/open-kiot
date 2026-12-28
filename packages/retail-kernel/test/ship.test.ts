// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer kernel
// [2026-12-28 01:55 AM Johnny Chu - Chu Hoàng Anh] L2-SHIP — tách tiền ship thu hộ khỏi phần thu của đơn (NT-BH-111 của Kế toán).
import { describe, expect, it } from 'vitest';
import { splitShip, type PaymentInput } from '../src/index.js';

const tach = (p: PaymentInput[], ship = '30000', o: { qrWait?: boolean; debt?: string } = {}) => splitShip(p, ship, { qrWait: false, ...o });
const loi = (f: () => unknown) => { try { f(); return 'được'; } catch (e) { return (e as { code: string }).code; } };

describe('L2-SHIP splitShip', () => {
  it('tiền mặt trước dù đứng sau, rồi theo thứ tự; tổng hai phần luôn bằng khách trả', () => {
    const r = tach([{ method: 'CK', amount: '90000' }, { method: 'POS', amount: '20000' }, { method: 'TM', amount: '10000' }], '115000');
    expect([r.ship, r.payments, r.change]).toEqual([[{ method: 'TM', amount: '10000' }, { method: 'CK', amount: '90000' }, { method: 'POS', amount: '15000' }], [{ method: 'POS', amount: '5000' }], '0']);
  });
  it('tiền thối ở lại phần của đơn; cả khoản tiền mặt là tiền ship thì đi theo tiền ship', () => {
    expect(tach([{ method: 'TM', amount: '130000', tendered: '150000' }])).toEqual({ payments: [{ method: 'TM', amount: '100000', tendered: '120000' }], ship: [{ method: 'TM', amount: '30000' }], change: '20000' });
    expect(tach([{ method: 'TM', amount: '30000', tendered: '50000' }])).toEqual({ payments: [], ship: [{ method: 'TM', amount: '30000', tendered: '50000' }], change: '20000' });
  });
  it('QR đã về thì dùng được, QR còn chờ và voucher thì không', () => {
    expect(tach([{ method: 'QR', amount: '130000' }]).ship).toEqual([{ method: 'QR', amount: '30000' }]);
    expect([loi(() => tach([{ method: 'QR', amount: '130000' }], '30000', { qrWait: true })), loi(() => tach([{ method: 'VOUCHER', amount: '130000' }])), loi(() => tach([{ method: 'TM', amount: '29999' }, { method: 'VOUCHER', amount: '90000' }]))]).toEqual(Array(3).fill('SHIP_NOT_COLLECTED'));
  });
  it('số tiền: đồng nguyên, lớn hơn 0, tối đa 100 triệu', () => {
    const p = [{ method: 'TM', amount: '200000000' }];
    expect(['0', '0.5', '100000001', '100000000', '1'].map((x) => loi(() => tach(p, x)))).toEqual(['SHIP_AMOUNT', 'SHIP_AMOUNT', 'SHIP_AMOUNT', 'được', 'được']);
  });
  it('ghi nợ thì không có tiền thối', () => {
    expect([loi(() => tach([{ method: 'TM', amount: '50000', tendered: '60000' }], '30000', { debt: '1000' })), loi(() => tach([{ method: 'TM', amount: '50000' }], '30000', { debt: '1000' }))]).toEqual(['DEBT_MISMATCH', 'được']);
  });
});
