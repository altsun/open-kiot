// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 12:36 AM Johnny Chu - Chu Hoàng Anh] P5-QUET — hiện và đọc số tiền ở màn bán theo open-pos@104b3075:react/packages/pos-core/src/money.ts:13-33.
import { describe, expect, it } from 'vitest';
import { buildBill } from '../src/model/print/bill';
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
  it('bill: tổng giảm giá bằng tiền hàng trừ tổng thanh toán, không giảm thì không in dòng đó', () => {
    const bill = (discount: string, gross: string) => buildBill({ quay: 'Q1', sale_id: 'kiot.sale:1', sale_no: 'BL-1', business_date: '2026-12-28', created_at: '2026-12-28T04:05:06Z', partner_name: '', payment_status: 'paid', accounting_status: '',
      lines: [{ line_key: 'a', item_id: 'i', sku: 'A', name: 'Áo', unit: 'Cái', qty: '3', unit_price_gross: '33333', discount_gross: discount, tax_code: 'KCT', gross, net: gross, tax: '0', is_gift: false }],
      totals: { before_tax: gross, tax: '0', total: gross }, paid_total: gross, debt: '0', offset: '0', change: '0', payments: [{ method: 'TM', amount: gross, tendered: null }] }, { store: 'A', cashier: 'Lan' }).summary.map((r) => [r.label, r.value]);
    expect([bill('9999', '90000'), bill('0', '99999')]).toEqual([expect.arrayContaining([['Tổng tiền hàng', '99.999'], ['Tổng giảm giá', '-9.999'], ['TỔNG THANH TOÁN', '90.000']]), expect.not.arrayContaining([['Tổng giảm giá', expect.anything()]])]);
  });
});
