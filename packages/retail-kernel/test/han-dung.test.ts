// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer kernel
// [2026-12-27 03:34 PM Johnny Chu - Chu Hoàng Anh] L4-HAN-DUNG — golden theo open-pos@104b3075 include/class-tgs-pos-expiring-products.php (matches_expiry_filter, summarize_expiry_entries, thứ tự dòng).
import { describe, expect, it } from 'vitest';
import { daysLeft, expiryEntries, expirySummary } from '../src/index.js';

const NAY = '2026-12-27', L = (lotNo: string, expDate: string | null, qty = '1') => ({ lotNo, expDate, qty });
const lots = [L('C', null), L('XA', '2027-06-30'), L('QUA', '2026-12-20'), L('GAN', '2027-01-03', '2.5'), L('NAY', NAY), L('GAN2', '2027-01-04')];
const ten = (days: number, datedOnly: boolean, noLot = '3') => expiryEntries(lots, noLot, NAY, { days, datedOnly }).map((e) => e.lotNo);

describe('L4-HAN-DUNG hàng sắp hết hạn', () => {
  it('lọc số ngày: còn đúng 7 ngày thì có, 8 ngày thì không; quá hạn và hết hạn hôm nay vẫn có; 0 = không giới hạn', () => {
    expect(ten(7, true)).toEqual(['QUA', 'NAY', 'GAN']); expect(ten(8, true)).toEqual(['QUA', 'NAY', 'GAN', 'GAN2']); expect(ten(0, true)).toEqual(['QUA', 'NAY', 'GAN', 'GAN2', 'XA']);
    expect([daysLeft('2026-12-20', NAY), daysLeft(NAY, NAY), daysLeft('2027-01-03', NAY), daysLeft('2028-03-01', '2028-02-28'), daysLeft(null, NAY)]).toEqual([-7, 0, 7, 2, null]);
  });
  it('hàng không hạn: lọc "tất cả" thì có dù đặt số ngày, xếp sau cùng, phần không lô trước lô có số; "chỉ hàng có hạn" thì bỏ', () => {
    expect(ten(7, false)).toEqual(['QUA', 'NAY', 'GAN', '', 'C']); expect(ten(7, false, '0')).toEqual(['QUA', 'NAY', 'GAN', 'C']); expect(ten(7, false, '-2')).toEqual(['QUA', 'NAY', 'GAN', 'C']);
  });
  it('cùng lô ở hai kho gộp một dòng; cùng số khác hạn là hai dòng; cùng hạn xếp theo số lô', () => {
    expect(expiryEntries([L('B', '2027-01-03', '1.25'), L('A', '2027-01-03'), L('B', '2027-01-03', '2'), L('B', '2027-02-01')], '0', NAY, { days: 0, datedOnly: false }).map((e) => [e.lotNo, e.expDate, e.qty, e.daysLeft]))
      .toEqual([['A', '2027-01-03', '1', 7], ['B', '2027-01-03', '3.25', 7], ['B', '2027-02-01', '1', 36]]);
  });
  it('số gộp: tổng chỉ tính dòng đang hiện, hạn gần nhất; toàn hàng không hạn thì không có hạn', () => {
    expect(expirySummary(expiryEntries(lots, '0', NAY, { days: 7, datedOnly: true }))).toEqual({ totalQty: '4.5', earliest: '2026-12-20', minDays: -7 });
    expect(expirySummary(expiryEntries([], '3', NAY, { days: 0, datedOnly: false }))).toEqual({ totalQty: '3', earliest: null, minDays: null });
  });
});
