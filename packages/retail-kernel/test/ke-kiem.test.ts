// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer kernel
// [2026-12-27 02:31 PM Johnny Chu - Chu Hoàng Anh] L4-KE — kỳ vọng chép tay từ open-pos@104b3075 class-tgs-pos-ajax-shelf-layout.php clean_shelves.
import { describe, expect, it } from 'vitest';
import { cleanShelves, MAX_SHELF_SKUS, shelfSkuCount } from '../src/index.js';

describe('L4-KE cấu hình kệ kiểm kho', () => {
  it('giữ thứ tự kệ và mã; mã trùng giữ lần đầu, kể cả giữa hai kệ; kệ hết mã thì bỏ, tên trống đánh số theo kệ còn lại', () => {
    expect(cleanShelves([{ name: ' Kệ sữa ', skus: ['B', 'A', 'B', ' '] }, { name: 'Trùng hết', skus: ['A'] }, { name: '', skus: ['C'] }, { skus: ['D'] }, { name: 'Rỗng' }]))
      .toEqual([{ name: 'Kệ sữa', skus: ['B', 'A'] }, { name: 'Kệ 2', skus: ['C'] }, { name: 'Kệ 3', skus: ['D'] }]);
  });
  it('tên bỏ thẻ HTML, cắt 60 ký tự (đếm chữ, không đếm byte); mã bỏ ký tự điều khiển, giữ số 0 đầu, quá 64 byte thì bỏ', () => {
    const r = cleanShelves([{ name: '<b>Kệ</b>\u0000 1<script>alert(1)</script>\ud800', skus: ['00\t12\u0007', 'x'.repeat(64), 'y'.repeat(65), 'ệ'.repeat(22)] }, { name: 'ệ'.repeat(70), skus: ['Z'] }]);
    expect(r).toEqual([{ name: 'Kệ 1', skus: ['0012', 'x'.repeat(64)] }, { name: 'ệ'.repeat(60), skus: ['Z'] }]);
  });
  it('tối đa 20.000 mã, phần sau bỏ', () => {
    const r = cleanShelves([{ name: 'A', skus: Array.from({ length: 19_999 }, (_, i) => `a${i}`) }, { name: 'B', skus: ['b1', 'b2', 'b3'] }, { name: 'C', skus: ['c'] }]);
    expect([shelfSkuCount(r), r.map((s) => s.skus.length)]).toEqual([MAX_SHELF_SKUS, [19_999, 1]]);
  });
});
