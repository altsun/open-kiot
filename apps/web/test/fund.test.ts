// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 03:08 PM Johnny Chu - Chu Hoàng Anh] L1-QUY — khoảng ngày, kiểm khoản ghi tay, danh sách chi nhánh phải chọn.
import { describe, expect, it } from 'vitest';
import { addAmount, branchesToPick, entryIssue, entryWarn, fixRange, fundOff, quickRange } from '../src/model/fund/rules';

it('sổ đang tắt: nhận mã chi nhánh, kể cả cửa hàng không chia chi nhánh; lỗi 403 khác thì không', () => {
  expect([{ details: { code: 'FUND_OFF', chi_nhanh: 'CN1' } }, { details: { code: 'FUND_OFF', chi_nhanh: '' } }, { details: { code: 'BRANCH_OUT_OF_SCOPE' } }, null].map(fundOff)).toEqual(['CN1', '', null, null]);
});

describe('L1-QUY khoảng ngày', () => {
  it('Hôm nay / 7 ngày / 30 ngày tính lùi từ ngày máy chủ, qua tháng và năm nhuận', () => {
    expect([quickRange('today', '2026-12-27'), quickRange('7', '2026-12-03'), quickRange('30', '2028-03-10')]).toEqual([
      { from: '2026-12-27', to: '2026-12-27' }, { from: '2026-11-27', to: '2026-12-03' }, { from: '2028-02-10', to: '2028-03-10' }]);
  });
  it('từ ngày vượt đến ngày thì đến ngày theo', () => {
    expect([fixRange({ from: '2026-12-20', to: '2026-12-10' }), fixRange({ from: '2026-12-01', to: '2026-12-10' })]).toEqual([{ from: '2026-12-20', to: '2026-12-20' }, { from: '2026-12-01', to: '2026-12-10' }]);
  });
});

describe('L1-QUY khoản ghi tay', () => {
  const e = { type: 'company_float', amount: '500000', date: '2026-12-27', today: '2026-12-27' };
  it('số tiền lớn hơn 0, chia hết 1.000, không ghi cho ngày mai', () => {
    expect([entryIssue(e), entryIssue({ ...e, amount: null }), entryIssue({ ...e, amount: '0' }), entryIssue({ ...e, amount: '1500' }), entryIssue({ ...e, date: '2026-12-28' }), entryIssue({ ...e, type: 'la' })])
      .toEqual([null, 'fund_need_amount', 'fund_need_amount', 'fund_not_thousand', 'fund_future', 'fund_bad_entry']);
  });
  it('nút cộng nhanh cộng dồn; chỉ nhắc ở tồn két đầu và nộp ngân hàng', () => {
    expect([addAmount(null, '100000'), addAmount('100000', '5000000')]).toEqual(['100000', '5100000']);
    expect(['opening_cash', 'bank_deposit', 'company_float', 'other_out'].map(entryWarn)).toEqual(['fund_warn_opening', 'fund_warn_deposit', null, null]);
  });
});

it('L1-QUY nhiều chi nhánh thì lấy danh sách từ lỗi của máy chủ; lỗi khác thì không', () => {
  expect(branchesToPick({ status: 400, details: { code: 'BRANCH_REQUIRED', branches: ['', 'CN1'] } })).toEqual(['', 'CN1']);
  expect([branchesToPick({ details: { code: 'KHAC', branches: ['x'] } }), branchesToPick(new TypeError('x')), branchesToPick(null)]).toEqual([null, null, null]);
});
