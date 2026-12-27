// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 10:14 PM Johnny Chu - Chu Hoàng Anh] L2-QR-GD — luật thuần của màn Giao dịch thanh toán: số tiền, trạng thái, phân trang, bảng Excel.
import { describe, expect, it } from 'vitest';
import { amountText, isBankTxnHash, pageCount, pageTotal, pageWindow, sheetRows, txnStatus, type BankTxn } from '../src/model/bank-txn/api';

const gd = (o: Partial<BankTxn>): BankTxn => ({ id: '1', number: 'FT1', time: '10:00', amount: '1000', description: 'nd', status: '00', direction: '', customer: 'KH', account: '1', virtual_account: 'v', branch: 'cn', terminal: 'q', method: 'QR', detail_url: '', ...o });
describe('L2-QR-GD màn giao dịch', () => {
  it('số tiền: số dương thì chấm nghìn, còn lại giữ chữ ngân hàng; tổng không mất số lớn', () => {
    expect(['1234567', '-5', '0', 'abc', ''].map(amountText)).toEqual(['1.234.567', '-5', '0', 'abc', '']);
    expect(pageTotal([gd({ amount: '9007199254740993' }), gd({ amount: 'x' }), gd({ amount: '-1' })])).toBe(9007199254740992n);
    expect(['00', 'success', '', '05'].map(txnStatus)).toEqual(['ok', 'ok', 'none', 'error']);
  });
  it('phân trang: một trang thì ẩn; năm trang quanh trang đang xem, có đầu, cuối', () => {
    expect([pageCount(0, 10), pageCount(21, 10), pageWindow(0, 10, 10)]).toEqual([1, 3, []]);
    expect([pageWindow(0, 100, 10), pageWindow(5, 100, 10), pageWindow(9, 100, 10), pageWindow(1, 60, 10)]).toEqual([[0, 1, 2, 3, 4, 'gap', 9], [0, 'gap', 3, 4, 5, 6, 7, 'gap', 9], [0, 'gap', 5, 6, 7, 8, 9], [0, 1, 2, 3, 4, 5]]);
  });
  it('Excel: mỗi dòng 12 cột, dòng cuối là tổng; địa chỉ màn', () => {
    const r = sheetRows([gd({}), gd({ amount: '2500', status: '05' })], ((k: string) => k) as never);
    expect(r).toEqual([['1', '10:00', '1.000', 'FT1', 'KH', '1', 'v', 'cn', 'q', 'QR', 'nd', 'bt_ok'], ['2', '10:00', '2.500', 'FT1', 'KH', '1', 'v', 'cn', 'q', 'QR', 'nd', '05'], ['2', 'bt_total', '3.500', '', '', '', '', '', '', '', '', '']]);
    expect(['#/giao-dich', '#/giao-dich?x', '#/giao-dich-khac'].map(isBankTxnHash)).toEqual([true, true, false]);
  });
});
