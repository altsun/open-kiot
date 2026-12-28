// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 06:20 PM Johnny Chu - Chu Hoàng Anh] L2-KHO-QUA-BAN — số quà còn thiếu ở kho quà và luật số lượng khi chuyển sang kho quà.
import { describe, expect, it } from 'vitest';
import { giftShort, transferProblem } from '../src/model/sale/gift-stock';

const r = (x: object = {}) => ({ type: 'gift' as const, gift_qty: '3', gift_stock: '1', gift_ratio: '1', item_id: 'I', ...x });
describe('L2-KHO-QUA-BAN', () => {
  it('thiếu = số tặng trừ tồn, tồn âm tính như 0, tính theo ĐVT nhỏ nhất và làm tròn lên', () => {
    expect([r(), r({ gift_stock: '-4' }), r({ gift_ratio: '12' }), r({ gift_stock: '2.5' }), r({ gift_qty: '1.0000', gift_stock: '0' })].map(giftShort)).toEqual(['2', '3', '24', '1', '1']);
  });
  it('đủ tồn, dòng giảm giá, chưa biết tồn, chưa có mặt hàng thì không mời chuyển', () => {
    expect([r({ gift_stock: '3' }), r({ gift_stock: '9' }), r({ type: 'discount' }), r({ gift_stock: null }), r({ gift_stock: undefined }), r({ item_id: '' })].map(giftShort)).toEqual([null, null, null, null, null, null]);
  });
  it('số chuyển phải lớn hơn 0 và không quá tồn kho bán; chưa biết tồn thì để máy chủ kiểm', () => {
    expect([transferProblem(null, '5'), transferProblem('0', '5'), transferProblem('5.0001', '5'), transferProblem('5', '5'), transferProblem('0.5', '5'), transferProblem('99', undefined), transferProblem('1', '0')]).toEqual(['gs_qty', 'gs_qty', 'gs_over', null, null, null, 'gs_over']);
  });
});
