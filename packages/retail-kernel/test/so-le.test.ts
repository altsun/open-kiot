// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer kernel
// [2026-12-28 02:07 AM Johnny Chu - Chu Hoàng Anh] L1-SO-LE — số lượng lẻ: các ca của open-pos@104b3075:react/packages/pos-core/src/verify.test.ts:116 và react/src/features/cart/cartLogic.test.ts:252.
import { describe, expect, it } from 'vitest';
import { floorQty, isWholeQty, qtyDecimalsOf, qtyFits, qtyForUnit } from '../src/index.js';

describe('L1-SO-LE số lượng lẻ', () => {
  it('làm tròn xuống tới n chữ số lẻ, không sai số', () => {
    expect([floorQty('0.3', 3), floorQty('333.6669', 3), floorQty('0.9999', 3), floorQty('2.9999', 0), floorQty('0.7', 0), floorQty('1.1500', 3)]).toEqual(['0.3', '333.666', '0.999', '2', '0', '1.15']);
  });
  it('ĐVT được bán số lẻ thì 3 chữ số, còn lại chỉ số nguyên', () => {
    expect([qtyDecimalsOf(true), qtyDecimalsOf(false), qtyDecimalsOf(undefined)]).toEqual([3, 0, 0]);
    expect([qtyFits('0.325', 3), qtyFits('0.3255', 3), qtyFits('1.5', 0), qtyFits('2.000', 0), isWholeQty('10'), isWholeQty('0.001')]).toEqual([true, false, false, true, true, false]);
  });
  it('sang ĐVT không bán số lẻ thì bỏ phần lẻ, tối thiểu 1; được bán số lẻ hoặc đang nguyên thì giữ', () => {
    expect([qtyForUnit('0.3', false), qtyForUnit('2.7', undefined), qtyForUnit('0.3', true), qtyForUnit('2', false)]).toEqual(['1', '2', '0.3', '2']);
  });
});
