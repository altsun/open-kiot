// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 04:18 PM Johnny Chu - Chu Hoàng Anh] L2-MAN-TIEN — phần tính của hộp thu nợ và hộp sửa hình thức.
import { describe, expect, it } from 'vitest';
import { byOrigin, readCollect, readFix } from '../src/model/debt/api';
import { debtEn } from '../src/i18n/debt-en';
import { debtVi } from '../src/i18n/debt-vi';

const vi = { locale: 'vi-VN' };
describe('L2-MAN-TIEN', () => {
  it('số tiền thu nợ: để trống là thu hết phần còn nợ; quá, bằng 0, không đọc được thì chặn', () => {
    expect(['', ' ', '120.000', '300.000'].map((x) => readCollect(x, '300000', vi))).toEqual([{ amount: '300000' }, { amount: '300000' }, { amount: '120000' }, { amount: '300000' }]);
    expect(['300.001', '0', 'abc'].map((x) => readCollect(x, '300000', vi))).toEqual([{ issue: 'over' }, { issue: 'zero' }, { issue: 'bad' }]);
  });
  it('khoản đã chia gộp về khoản thu gốc; bộ mới phải khớp từng đồng, mỗi hình thức một dòng', () => {
    const L = (origin_id: string, method: string, amount: string) => ({ origin_id, method, amount });
    expect(byOrigin([L('a', 'CK', '100000'), L('a', 'TM', '200000'), L('b', 'QR', '50000')])).toEqual([
      { origin_id: 'a', total: '300000', lines: [{ method: 'CK', amount: '100000' }, { method: 'TM', amount: '200000' }] }, { origin_id: 'b', total: '50000', lines: [{ method: 'QR', amount: '50000' }] }]);
    const R = (...x: [string, string][]) => readFix(x.map(([method, text]) => ({ method, text })), '300000', vi);
    expect(R(['CK', '100.000'], ['TM', '200.000'])).toEqual({ issue: null, left: '0', lines: [{ method: 'CK', amount: '100000' }, { method: 'TM', amount: '200000' }] });
    expect([R(['CK', '299.999']), R(['CK', '300.001']), R(['CK', '300.000'], ['TM', '']), R(['CK', '100.000'], ['CK', '200.000'])].map((r) => [r.issue, r.left])).toEqual([['left', '1'], ['left', '-1'], ['bad', '0'], ['same', '0']]);
  });
  it('chữ tiếng Anh đủ khoá', () => expect(Object.keys(debtEn).sort()).toEqual(Object.keys(debtVi).sort()));
});
