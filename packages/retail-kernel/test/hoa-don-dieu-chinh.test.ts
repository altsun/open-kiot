// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer kernel
// [2026-12-27 05:33 PM Johnny Chu - Chu Hoàng Anh] P5-HDDT-DC — số giảm của hoá đơn điều chỉnh.
import { describe, expect, it } from 'vitest';
import { invoiceLine, invoiceReductions, priceLine } from '../src/index.js';

const goc = (unitPriceGross: string, unitQty: string, taxRate: string, discountGross = '0') => { const x = { unitPriceGross, unitQty, taxRate, discountGross }; return { invoice: invoiceLine(x), taxRate, paid: priceLine(x).gross }; };
const cong = (xs: { net: string; tax: string; gross: string }[]) => (['net', 'tax', 'gross'] as const).map((k) => xs.reduce((n, x) => n + BigInt(x[k]), 0n).toString());

describe('P5-HDDT-DC số giảm khi trả hàng', () => {
  it('trả một phần: giảm đúng tiền hoàn, tách thuế theo thuế suất; trả nốt thì nhận phần còn lại, tổng về đúng hoá đơn gốc', () => {
    const l = goc('100000', '3', '8');
    const r = invoiceReductions({ ...l, refunds: ['100000', '100000', '100000'] });
    expect(r[0]).toEqual({ net: '92593', tax: '7407', gross: '100000' });
    expect(cong(r)).toEqual([l.invoice.net, l.invoice.tax, l.invoice.gross]);
  });
  it('hoàn ít hơn số đã trả thì không giảm hết hoá đơn; quà hoàn 0đ thì giảm 0', () => {
    expect(invoiceReductions({ ...goc('100000', '1', '10'), refunds: ['60000', '0'] })).toEqual([{ net: '54545', tax: '5455', gross: '60000' }, { net: '0', tax: '0', gross: '0' }]);
  });
  it('thuế 0% khai cao hơn số đã thu vì đơn giá làm tròn lên: trả đủ thì giảm hết số đã khai', () => {
    const l = goc('100000', '3', '0', '1');
    expect(BigInt(l.invoice.gross) >= BigInt(l.paid)).toBe(true);
    expect(cong(invoiceReductions({ ...l, refunds: ['99999', '200000'] }))).toEqual([l.invoice.net, '0', l.invoice.gross]);
  });
  it('hoàn vượt số khách đã trả hoặc số âm thì báo lỗi, không khai', () => {
    expect(() => invoiceReductions({ ...goc('100000', '1', '8'), refunds: ['60000', '40001'] })).toThrow('vượt');
    expect(() => invoiceReductions({ ...goc('100000', '1', '8'), refunds: ['-1'] })).toThrow();
  });
  it('20.000 cách chia ngẫu nhiên: mỗi lần tiền hàng cộng thuế bằng tổng, không số nào âm; trả đủ thì hết hoá đơn', () => {
    let s = 7;
    const rnd = (n: number) => { s = (s * 1103515245 + 12345) % 2147483648; return s % n; };
    for (let i = 0; i < 20_000; i++) {
      const l = goc(String(1 + rnd(900_000)), String(1 + rnd(9)), ['0', '5', '8', '10', 'KCT'][rnd(5)]!), paid = Number(l.paid), a = rnd(paid + 1), b = rnd(paid - a + 1);
      const refunds = [a, b, paid - a - b].map(String), r = invoiceReductions({ ...l, refunds });
      for (const x of r) if (BigInt(x.net) + BigInt(x.tax) !== BigInt(x.gross) || BigInt(x.net) < 0n || BigInt(x.tax) < 0n) throw new Error(JSON.stringify([l, refunds, r]));
      expect(cong(r)).toEqual([l.invoice.net, l.invoice.tax, l.invoice.gross]);
    }
  });
});
