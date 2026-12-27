// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// [2026-12-27 11:06 AM Johnny Chu - Chu Hoàng Anh] L4-QUY — vector sổ quỹ két (open-pos@104b3075 class-tgs-pos-cash-fund-service.php add_entry:299, balance_before:718, daily_book:790, fund_status:874; react/src/features/quy/quy.ts:42).
import { describe, expect, it } from 'vitest';
import { cashBook, checkFundEntry, fundStatus, FundRuleError, FUND_ENTRY_TYPES } from '../src/index.js';

const code = (f: () => unknown) => { try { f(); } catch (e) { return e instanceof FundRuleError ? e.code : String(e); } return 'NONE'; };

describe('L4-QUY ghi tay vào sổ quỹ', () => {
  it('năm loại khoản đúng chiều của open-pos', () => {
    expect(Object.fromEntries(Object.entries(FUND_ENTRY_TYPES).map(([k, v]) => [k, v.direction])))
      .toEqual({ company_float: 'in', opening_cash: 'in', other_in: 'in', bank_deposit: 'out', other_out: 'out' });
  });
  it('số tiền > 0, chia hết 1.000, không ngày tương lai, loại phải có trong danh mục', () => {
    const ok = { type: 'other_in', amount: '1500000', date: '2026-12-20', today: '2026-12-27' };
    expect(checkFundEntry(ok)).toBe('1500000');
    expect(code(() => checkFundEntry({ ...ok, amount: '0' }))).toBe('AMOUNT_INVALID');
    expect(code(() => checkFundEntry({ ...ok, amount: '1500500' }))).toBe('AMOUNT_STEP');
    expect(code(() => checkFundEntry({ ...ok, amount: '1.5' }))).toBe('AMOUNT_INVALID');
    expect(code(() => checkFundEntry({ ...ok, date: '2026-12-28' }))).toBe('FUTURE_DATE');
    expect(code(() => checkFundEntry({ ...ok, type: 'luong' }))).toBe('ENTRY_TYPE_INVALID');
  });
});

describe('L4-QUY sổ theo ngày', () => {
  const base = {
    openDate: '2026-12-20',
    manual: [
      { date: '2026-12-01', type: 'company_float' as const, amount: '2000000' }, // trước ngày mở sổ: vẫn tính
      { date: '2026-12-21', type: 'bank_deposit' as const, amount: '1000000' },
      { date: '2026-12-22', type: 'other_out' as const, amount: '200000' },
    ],
    sales: { '2026-12-19': '9000000', '2026-12-20': '500000', '2026-12-22': '300000' }, // 19/12 trước mở sổ: bỏ
    refunds: { '2026-12-22': '100000' },
  };
  it('tồn đầu = ghi tay từ đầu + tự động từ ngày mở sổ; từng ngày đầu → phát sinh → cuối; bỏ ngày trống; mới nhất trước', () => {
    const b = cashBook({ ...base, from: '2026-12-20', to: '2026-12-23' });
    expect(b.opening).toBe('2000000');
    expect(b.closing).toBe('1500000');
    expect(b.rows).toEqual([
      { date: '2026-12-22', opening: '1500000', cash_sale: '300000', manual_in: '0', cash_refund: '100000', deposit: '0', manual_out: '200000', closing: '1500000' },
      { date: '2026-12-21', opening: '2500000', cash_sale: '0', manual_in: '0', cash_refund: '0', deposit: '1000000', manual_out: '0', closing: '1500000' },
      { date: '2026-12-20', opening: '2000000', cash_sale: '500000', manual_in: '0', cash_refund: '0', deposit: '0', manual_out: '0', closing: '2500000' },
    ]);
  });
  it('xem khoảng sau: tồn đầu gồm mọi phát sinh trước đó, khớp tồn cuối của khoảng trước', () => {
    expect(cashBook({ ...base, from: '2026-12-23', to: '2026-12-23' })).toEqual({ opening: '1500000', closing: '1500000', rows: [] });
  });
  it('chưa mở sổ ⇒ chỉ có ghi tay', () => {
    expect(cashBook({ ...base, openDate: null, from: '2026-12-20', to: '2026-12-23' }).closing).toBe('800000');
  });
  it('khoảng ngày ngược / quá 366 ngày ⇒ lỗi', () => {
    expect(code(() => cashBook({ ...base, from: '2026-12-23', to: '2026-12-20' }))).toBe('RANGE_INVALID');
    expect(code(() => cashBook({ ...base, from: '2025-01-01', to: '2026-12-20' }))).toBe('RANGE_TOO_LONG');
  });
});

describe('L4-QUY tình trạng quỹ', () => {
  const s = { alertAmount: '20000000', alertDays: 3, lastDeposit: '2026-12-25', today: '2026-12-27' };
  it('âm ⇒ negative; ≥ mốc tiền ⇒ too_much; ≥ số ngày chưa nộp ⇒ stale; còn lại good', () => {
    expect(fundStatus({ ...s, balance: '-1000' }).code).toBe('negative');
    expect(fundStatus({ ...s, balance: '20000000' }).code).toBe('too_much');
    expect(fundStatus({ ...s, balance: '100000', lastDeposit: '2026-12-24' })).toEqual({ code: 'stale', days: 3 });
    expect(fundStatus({ ...s, balance: '100000' }).code).toBe('good');
    expect(fundStatus({ ...s, balance: '100000', lastDeposit: null }).code).toBe('good');
  });
});
