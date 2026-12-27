// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 12:36 AM Johnny Chu - Chu Hoàng Anh] P5-QUET — hiện và đọc số tiền ở màn bán theo open-pos@104b3075:react/packages/pos-core/src/money.ts:13-33.
import { describe, expect, it } from 'vitest';
import { readMoney, showMoney } from '../src/model/sale/money';

const vi = { locale: 'vi-VN' };
describe('P5-QUET tiền trên màn', () => {
  it('hiện tiền kiểu Việt, không có số lẻ khi số tiền là đồng nguyên; giá có số lẻ thật thì hiện ra, không giấu', () => {
    expect(['1234567', '1234567.00', '0', '-60000', '92592.59'].map((x) => showMoney(x, vi).replace(/[\s\u00a0]?₫|đ/g, ''))).toEqual(['1.234.567', '1.234.567', '0', '-60.000', '92.592,59']);
  });
  it('đọc số tiền gõ tay: bỏ dấu chấm, khoảng trắng, chữ đồng; không đọc được hoặc số âm thì coi như chưa nhập', () => {
    expect(['1.234.567', '1234567', ' 1.234.567 ', '1.234.567đ', '1.234.567 ₫'].map((x) => readMoney(x, vi))).toEqual(Array(5).fill('1234567'));
    expect(['', 'abc', '-5000'].map((x) => readMoney(x, vi))).toEqual([null, null, null]);
  });
});
