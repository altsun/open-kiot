// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer kernel
// [2026-12-27 03:08 PM Johnny Chu - Chu Hoàng Anh] L4-LO-1 — số trong ca "ví dụ của sợi" chép tay từ sợi hoanganh8389/open-ketoan:inventory.fefo-picking 0.3.1, bảng Ví dụ minh hoạ.
import { describe, expect, it } from 'vitest';
import { checkLotCount, chooseLots, fillLots, lotCountDiff, noLotQty, pickLots, type LotOnHand } from '../src/index.js';

const lo = (lotId: string, expDate: string | null, qty: string, firstDate = '2026-01-01'): LotOnHand => ({ lotId, expDate, qty, firstDate });
const gon = (ps: { lotId: string; qty: string }[]) => ps.map((p) => [p.lotId, p.qty]);

describe('L4-LO chọn lô', () => {
  it('ví dụ của sợi FEFO: ngày 14/12 cần 8; bán bỏ lô quá hạn, chuyển kho vẫn lấy', () => {
    const ton = [lo('3', null, '4'), lo('2', '2027-03-31', '10'), lo('1', '2026-11-30', '5')];
    expect(gon(pickLots('8', ton, { saleDate: '2026-12-14' }))).toEqual([['2', '8']]);
    expect(gon(pickLots('8', ton))).toEqual([['1', '5'], ['2', '3']]);
    expect(gon(pickLots('100', ton))).toEqual([['1', '5'], ['2', '10'], ['3', '4']]);
  });
  it('hết hạn đúng ngày bán vẫn lấy; cùng hạn thì lô vào trước, rồi lô khai trước; số lẻ cộng đúng', () => {
    expect(gon(pickLots('1', [lo('1', '2026-12-14', '5')], { saleDate: '2026-12-14' }))).toEqual([['1', '1']]);
    expect(gon(pickLots('1', [lo('1', '2026-12-13', '5')], { saleDate: '2026-12-14' }))).toEqual([]);
    expect(gon(pickLots('0.3', [lo('10', '2027-01-01', '1'), lo('9', '2027-01-01', '0.1'), lo('11', '2027-01-01', '0.1', '2025-12-31')]))).toEqual([['11', '0.1'], ['9', '0.1'], ['10', '0.1']]);
  });
  it('có lô gốc thì lấy lô gốc trước, không quá số còn ở kho; thiếu mới tự chọn', () => {
    expect(pickLots('5', [lo('1', '2027-01-01', '9'), lo('2', '2028-01-01', '2')], { origin: [{ lotId: '2', qty: '4' }] })).toEqual([{ lotId: '2', qty: '2', how: 'origin' }, { lotId: '1', qty: '3', how: 'fefo' }]);
    expect(gon(pickLots('1', [lo('1', '2027-01-01', '9')], { origin: [{ lotId: '1', qty: '4' }] }))).toEqual([['1', '1']]);
  });
  it('hàng về: đúng lô đã đi, theo thứ tự đã đi; dư ra là phần không lô', () => {
    expect(gon(fillLots('5', [{ lotId: '2', qty: '3' }, { lotId: '1', qty: '4' }]))).toEqual([['2', '3'], ['1', '2']]);
    expect(gon(fillLots('5', [{ lotId: '2', qty: '3' }]))).toEqual([['2', '3']]); expect(fillLots('5', [])).toEqual([]);
  });
  it('đếm theo lô: thiếu cả số và hạn, trùng lô, tổng lô vượt số đếm ⇒ báo; chênh đưa từng lô về đúng số đếm', () => {
    const l = (lotNo: string, expDate: string | null, qty: string) => ({ lotNo, expDate, qty });
    expect([checkLotCount('5', [l('', null, '1')]), checkLotCount('5', [l('A', null, '1'), l('A', null, '1')]), checkLotCount('5', [l('A', null, '3'), l('B', null, '2.0001')])]).toEqual(['LOT_EMPTY', 'LOT_DUPLICATE', 'LOT_OVER_COUNTED']);
    expect([checkLotCount('5', [l('A', null, '3'), l('A', '2027-01-01', '2')]), checkLotCount('0', [])]).toEqual([null, null]);
    expect(lotCountDiff([{ lotId: '1', qty: '5' }, { lotId: '2', qty: '3' }, { lotId: '3', qty: '1' }], [{ lotId: '1', qty: '2' }, { lotId: '3', qty: '1.0' }, { lotId: '4', qty: '6' }]))
      .toEqual([{ lotId: '1', qty: '-3' }, { lotId: '2', qty: '-3' }, { lotId: '4', qty: '6' }]);
  });
  it('phần không lô = tồn − các lô; âm khi bán quá phần lô còn hạn', () => {
    expect([noLotQty('10', [{ lotId: '1', qty: '4' }]), noLotQty('3', [{ lotId: '1', qty: '5' }]), noLotQty('7', [])]).toEqual(['6', '-2', '7']);
  });
});

// chọn lô trên phiếu (NT-BH-131)
describe('L4-LO-CHON lô người lập chọn', () => {
  const S = (lotId: string, lotNo: string, expDate: string | null, qty: string) => ({ lotId, lotNo, expDate, firstDate: '2026-01-01', qty });
  const kho = new Map([['X', [S('1', 'A1', '2027-03-01', '5'), S('2', 'A1', '2027-01-01', '2'), S('3', '', '2027-01-01', '9'), S('4', 'b2', null, '3')]]]);
  const W = (lineKey: string, qty: string, lotNo: string, them: object = {}) => ({ lineKey, itemId: 'X', qty, lotNo, ...them });
  it('lô đã chọn: chỉ lấy lô đó dù có lô hạn gần hơn; thiếu thì thôi, không lấy lô khác', () => {
    expect(pickLots('4', kho.get('X')!, { chosen: { lotNo: 'A1', expDate: '2027-03-01' } })).toEqual([{ lotId: '1', qty: '4', how: 'chosen' }]);
    expect(pickLots('4', kho.get('X')!, { chosen: { lotNo: 'A1', expDate: '2027-01-01' } })).toEqual([{ lotId: '2', qty: '2', how: 'chosen' }]); expect(pickLots('4', kho.get('X')!, { chosen: { lotNo: 'Z', expDate: null } })).toEqual([]);
  });
  it('kiểm lô chọn: không phân biệt hoa thường, hạn theo lô; cộng các dòng cùng lô; lô không số không chọn được', () => {
    expect(chooseLots([W('a', '2', 'a1'), W('b', '5', 'A1', { expDate: '2027-03-01' }), W('c', '3', 'B2')], kho)).toEqual({ lots: new Map([['a', { lotNo: 'A1', expDate: '2027-01-01' }], ['b', { lotNo: 'A1', expDate: '2027-03-01' }], ['c', { lotNo: 'b2', expDate: null }]]) });
    expect(chooseLots([W('a', '1.5', 'A1'), W('b', '1', 'A1')], kho)).toEqual({ code: 'LOT_OVER', lineKey: 'b', have: '2' }); expect(chooseLots([W('a', '1', '', { expDate: '2027-01-01' })], kho)).toEqual({ code: 'LOT_UNKNOWN', lineKey: 'a' });
    expect(chooseLots([{ ...W('a', '1', 'A1'), itemId: 'Y' }], kho)).toEqual({ code: 'LOT_UNKNOWN', lineKey: 'a' });
  });
});
