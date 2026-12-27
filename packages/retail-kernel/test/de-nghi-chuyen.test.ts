// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer kernel
// [2026-12-27 12:56 PM Johnny Chu - Chu Hoàng Anh] L4-DE-NGHI — golden: open-pos@104b3075 tests/test-de-nghi-uu-tien-ton.php (thứ tự D, B, E, F, A, C); open-ketoan@e387cf7f4 modules/de-nghi-dieu-chuyen/test/rules.test.ts.
import { describe, expect, it } from 'vitest';
import { keepLines, overStock, requestDayBlocked, requestStepBlocked, stockFirst, type RequestStatus, type RequestStep } from '../src/index.js';

describe('L4-DE-NGHI đề nghị điều chuyển', () => {
  it('hàng còn tồn trước, tồn nhiều trước, cùng tồn giữ thứ tự tìm, cắt sau khi xếp (golden open-pos)', () => {
    const rows = [['A', '0'], ['B', '5'], ['C', '0'], ['D', '12'], ['E', '5'], ['F', '0.5'], ['G', '-3']].map(([sku, qty]) => ({ sku, qty: qty! }));
    expect(stockFirst(rows, 20).map((r) => r.sku)).toEqual(['D', 'B', 'E', 'F', 'A', 'C', 'G']);
    expect(stockFirst(rows, 2).map((r) => r.sku)).toEqual(['D', 'B']); expect(stockFirst([], 5)).toEqual([]);
  });
  it('bỏ dòng thiếu mã hoặc số lượng bằng 0; số lượng cộng theo mã không vượt tồn, bằng tồn thì được', () => {
    expect(keepLines([{ itemId: 'a', qty: '1' }, { itemId: 'b', qty: '0' }, { qty: '3' }])).toEqual([{ itemId: 'a', qty: '1' }]);
    const ton = new Map([['a', '5']]);
    expect(overStock([{ itemId: 'a', qty: '2.5' }, { itemId: 'a', qty: '2.5' }], ton)).toBeNull();
    expect(overStock([{ itemId: 'a', qty: '2.5' }, { itemId: 'a', qty: '2.5001' }], ton)).toEqual({ itemId: 'a', asked: '5.0001', have: '5' });
    expect(overStock([{ itemId: 'la', qty: '1' }], ton)).toEqual({ itemId: 'la', asked: '1', have: '0' });
  });
  it('bước theo trạng thái: sửa khi chờ duyệt; duyệt, từ chối khi chờ duyệt hoặc đã duyệt; đã lập chuyển kho thì xong', () => {
    const duoc = (s: RequestStatus) => (['change', 'approve', 'reject'] as RequestStep[]).filter((x) => !requestStepBlocked(s, x));
    expect([duoc('pending'), duoc('approved'), duoc('converted'), duoc('rejected'), duoc('cancelled')]).toEqual([['change', 'approve', 'reject'], ['approve', 'reject'], [], [], []]);
  });
  it('người lập chỉ sửa đề nghị lập hôm nay, người duyệt lúc nào cũng được', () => {
    expect(requestDayBlocked('2026-12-27', '2026-12-27', false)).toBeNull(); expect(requestDayBlocked('2026-12-26', '2026-12-27', false)).toContain('hôm nay'); expect(requestDayBlocked('2026-12-01', '2026-12-27', true)).toBeNull();
  });
});
