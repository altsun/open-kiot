// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 02:02 AM Johnny Chu - Chu Hoàng Anh] L4-LECH-TON — đọc bảng đối chiếu dán từ bảng tính.
import { describe, expect, it } from 'vitest';
import { readCodes, readQty, readRef } from '../src/model/settings/stock-diff';

describe('L4-LECH-TON bản đối chiếu dán vào', () => {
  it('số: nhận dấu nghìn và dấu lẻ kiểu Việt lẫn Anh, số âm; một dấu trước đúng ba chữ số thì không đoán', () => {
    expect(['12', '-3', '1.234,5', '1,234.5', '1.234.567', '2,5', '2.25', '0,125', '12.345,6789'].map(readQty)).toEqual(['12', '-3', '1234.5', '1234.5', '1234567', '2.5', '2.25', '0.125', '12345.6789']);
    expect(['1.234', '1,234', '', 'abc', '1.23.4', '1,2,3', '1.23456', '12 3'].map(readQty)).toEqual(Array(8).fill(null));
  });
  it('dòng tiêu đề, dòng trống bỏ qua; thiếu cột, sai số, khai trùng thì báo đúng số dòng', () => {
    const r = readRef('Kho\tMã\tTồn\r\nkb1\tSUA 900\t12\n\nKB1\tTA\t2,5\nKB1\tta\t3\nKB2\tTA\nKB2\tMU\tx\n');
    expect(r.rows).toEqual([{ kho: 'KB1', sku: 'SUA 900', qty: '12' }, { kho: 'KB1', sku: 'TA', qty: '2.5' }]);
    expect(r.bad).toEqual([{ row: 5, text: 'KB1 | ta | 3' }, { row: 6, text: 'KB2 | TA' }, { row: 7, text: 'KB2 | MU | x' }]);
    expect(readRef('KB1;SUA;4').rows).toEqual([{ kho: 'KB1', sku: 'SUA', qty: '4' }]);
  });
  it('mã chi nhánh gõ tay: viết hoa, bỏ trùng', () => { expect(readCodes(' cn1, CN2;cn1\ncn3 ')).toEqual(['CN1', 'CN2', 'CN3']); });
});
