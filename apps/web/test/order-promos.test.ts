// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 06:14 PM Johnny Chu - Chu Hoàng Anh] L1-BILLZ-DON — gom khuyến mại của đơn đã lưu: theo dòng và theo chương trình, số quà đếm theo dòng quà.
import { describe, expect, it } from 'vitest';
import { lineDiscounts, promosOf } from '../src/model/orders/promos';

const u = (line_key: string, program_id: string, discount: string, x: object = {}) => ({ line_key, program_id, code: `M${program_id}`, name: `CT ${program_id}`, via_coupon: false, discount, gift: false, ...x });
const d = { lines: [{ line_key: 'a', qty: '2' }, { line_key: 'b', qty: '1.5' }, { line_key: 'q', qty: '3' }],
  promotions: [u('a', '1', '20000'), u('b', '1', '5000.5'), u('a', '2', '9999', { via_coupon: true }), u('q', '3', '0', { gift: true }), u('q', '3', '0', { gift: true })] };

describe('L1-BILLZ-DON khuyến mại của đơn', () => {
  it('cả đơn: mỗi chương trình một dòng, cộng tiền giảm, đánh dấu mã giảm giá, một dòng quà chỉ đếm một lần', () => {
    expect(promosOf(d).map((p) => [p.code, p.via_coupon, p.discount, p.gifts])).toEqual([['M1', false, '25000.5', '0'], ['M2', true, '9999', '0'], ['M3', false, '0', '3']]);
    expect(promosOf({ ...d, promotions: [] })).toEqual([]);
  });
  it('từng dòng: chỉ khoản giảm của dòng đó; dòng quà không hiện giảm 0đ', () => {
    expect(lineDiscounts(d, 'a').map((p) => [p.name, p.discount])).toEqual([['CT 1', '20000'], ['CT 2', '9999']]);
    expect(lineDiscounts(d, 'q')).toEqual([]);
  });
});
