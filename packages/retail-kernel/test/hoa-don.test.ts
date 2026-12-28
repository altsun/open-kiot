// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer kernel
// [2026-12-27 05:08 PM Johnny Chu - Chu Hoàng Anh] P5-HDDT — luật hoá đơn điện tử, ca lấy từ open-pos@104b3075: react/packages/pos-core/src/{tax,tax.legacy,einvoice}.test.ts.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { RETAIL_BUYER_LABEL, buyerProblem, divRound, fromScaled, invoiceBuyerName, invoiceLine, isBuyerError, priceLine, reviewLine, toScaled, type LineInput } from '../src/index.js';

const golden = JSON.parse(readFileSync(join(__dirname, '../../../tests/golden/hoa-don/G-L07-so-khai-hoa-don.json'), 'utf8')) as { rows: string[][] };
const line = (unitQty: string, unitPriceGross: string, taxRate: string, discountGross = '0'): LineInput => ({ unitQty, unitPriceGross, taxRate, discountGross });
/** Giảm % của hệ cũ ⇒ số tiền giảm cả dòng, giữ số lẻ của đồng. */
const percent = (qty: string, price: string, pct: string) => { const v = BigInt(qty) * BigInt(price) * BigInt(Math.round(Number(pct) * 10)); return `${v / 1000n}.${String(v % 1000n).padStart(3, '0')}`.replace(/\.?0+$/, ''); };

describe('số khai hoá đơn từng dòng', () => {
  it('khớp từng đồng 3.000 dòng do mã PHP của hệ cũ tính', () => {
    expect(golden.rows).toHaveLength(3000);
    const bad = golden.rows.filter(([qty, price, disc, pct, rate, paid, net, invUnit, invNet, invTax, invGross]) => {
      const l = line(qty!, price!, rate!, pct !== '0' ? percent(qty!, price!, pct!) : disc!), b = priceLine(l), i = invoiceLine(l);
      return b.gross !== paid || b.net !== net || i.unitPrice !== invUnit || i.net !== invNet || i.tax !== invTax || i.gross !== invGross;
    });
    expect(bad).toEqual([]);
  });
  it('đơn giá 2 số lẻ, chưa thuế dựng lại từ đơn giá, thuế nhận phần lệch', () => {
    expect(invoiceLine(line('5', '95000', '8'))).toEqual({ unitPrice: '87962.96', net: '439815', tax: '35185', gross: '475000' });
    expect(priceLine(line('24', '205000', '8')).net).toBe('4555556');
    expect(invoiceLine(line('24', '205000', '8'))).toEqual({ unitPrice: '189814.81', net: '4555555', tax: '364445', gross: '4920000' });
  });
  it('thuế 0% và không chịu thuế: đơn giá làm tròn lên, không khai thấp hơn số đã thu', () => {
    const three = { unitPrice: '33333.34', net: '100000', tax: '0', gross: '100000' };
    expect(invoiceLine(line('3', '100000', '0', '200000'))).toEqual(three);
    expect(invoiceLine(line('3', '100000', 'KCT', '200000'))).toEqual(three);
    for (const [q, p, d] of [['7', '10000', '333'], ['300', '1000', '1'], ['0.3', '99999', '0'], ['11', '1000.5', '0']] as const) {
      const l = line(q, p, '0', d); expect(BigInt(invoiceLine(l).gross) >= BigInt(priceLine(l).gross)).toBe(true);
    }
  });
  it('làm tròn nửa xa số 0 đúng cả khi số thực nhị phân lệch: 1,005 thành 1,01; đơn giá đúng nửa xu làm tròn lên', () => {
    const cents = (v: string) => fromScaled(divRound(toScaled(v, 6), 10_000n), 2);
    expect(Math.round(1.005 * 100) / 100).toBe(1); // cách làm sai mà luật này tránh
    expect(['1.005', '-1.005', '1.004999', '2.675'].map(cents)).toEqual(['1.01', '-1.01', '1', '2.68']);
    // 1.026 / 1,08 / 16 = 59,375 và 1.053 / 1,08 / 8 = 121,875; Math.round trên số thực ra 59,37 và 121,87
    expect([invoiceLine(line('16', '65', '8', '14')).unitPrice, invoiceLine(line('8', '132', '8', '3')).unitPrice]).toEqual(['59.38', '121.88']);
  });
  it('khai theo ĐVT bán: một vỉ 4 là một, không quy ra hộp', () => {
    expect(invoiceLine({ ...line('1', '29000', '8'), unitRatio: '4' })).toEqual({ unitPrice: '26851.85', net: '26852', tax: '2148', gross: '29000' });
  });
  it('dòng 0 đồng, số lượng 0', () => {
    expect(invoiceLine(line('2', '30000', '8', '60000'))).toEqual({ unitPrice: '0', net: '0', tax: '0', gross: '0' });
    expect(invoiceLine(line('0', '30000', '8'))).toEqual({ unitPrice: '0', net: '0', tax: '0', gross: '0' });
  });
});

describe('người mua trên hoá đơn', () => {
  const full = { name: 'Nguyễn An', address: '1 Phố', email: 'a@b.vn' };
  const field = (b: object) => buyerProblem(b)?.field ?? null;
  it('không mã số thuế: không đòi gì, chỉ báo email gõ sai', () => {
    expect([field({}), field({ name: 'Khách lẻ' }), field({ email: 'x@' })]).toEqual([null, null, 'email']);
  });
  it('mã 10, 12, 13 số nhận, kể cả có gạch; độ dài khác thì báo ô mã', () => {
    expect(['0101234567', '001099012345', '0101234567001', '0101234567-001'].map((taxCode) => field({ ...full, taxCode }))).toEqual([null, null, null, null]);
    expect(field({ ...full, taxCode: '01012345678' })).toBe('taxCode');
  });
  it('có mã: thiếu tên thật, thiếu địa chỉ, xét theo thứ tự ô', () => {
    expect(field({ taxCode: '0101234567', address: 'x' })).toBe('name');
    expect(buyerProblem({ taxCode: '0101234567', name: 'Khách lẻ', address: 'x' })).toMatchObject({ field: 'name', message: expect.stringContaining('Khách lẻ') });
    expect(field({ taxCode: '001099012345', name: 'An' })).toBe('address');
  });
  it('căn cước 12 số bắt buộc email; doanh nghiệp thì không, nhưng gõ là phải đúng', () => {
    expect(buyerProblem({ taxCode: '001099012345', name: 'An', address: 'x' })).toMatchObject({ field: 'email', message: expect.stringContaining('căn cước') });
    expect([field({ taxCode: '001099012345', name: 'An', address: 'x', email: 'sai' }), field({ taxCode: '0101234567', name: 'An', address: 'x' }), field({ taxCode: '0101234567', name: 'An', address: 'x', email: 'sai@' })]).toEqual(['email', null, 'email']);
  });
  it('nhãn khách lẻ thành "Bán cho người tiêu dùng"; tên thật giữ nguyên', () => {
    expect(['', 'khach  vang lai', 'KHÁCH LẺ', null].map(invoiceBuyerName)).toEqual(Array(4).fill(RETAIL_BUYER_LABEL));
    expect(invoiceBuyerName(' Chị Lan ')).toBe('Chị Lan');
  });
  it('nhận ra lỗi do thông tin người mua', () => {
    expect(['Mã số thuế người mua không hợp lệ', 'BUYER_TAX_CODE invalid', 'Lỗi mạng', null].map(isBuyerError)).toEqual([true, true, false, false]);
  });
});

describe('dòng nào gửi thuế', () => {
  const free = { gross: '0', sendTax: true };
  it('hàng không gửi thuế: bỏ và khoá, kể cả có tiền', () => {
    expect(reviewLine({ gross: '0', sendTax: false }, true)).toEqual({ send: false, lock: 'z' });
    expect(reviewLine({ gross: '5000', sendTax: false }, false)).toEqual({ send: false, lock: 'z' });
  });
  it('quà gắn với hàng dưới 24 tháng: bỏ và khoá; chưa rõ hàng chính thì không tự bỏ', () => {
    expect(reviewLine({ ...free, gift: { scope: 'line', parentUnder24: true } }, true)).toEqual({ send: false, lock: 'under24' });
    expect(reviewLine({ ...free, gift: { scope: 'line' } }, true)).toEqual({ send: true, lock: null });
    expect(reviewLine({ ...free, gift: { scope: 'line', parentUnder24: false } }, true)).toEqual({ send: true, lock: null });
    expect(reviewLine({ ...free, gift: { scope: 'unknown' } }, true)).toEqual({ send: true, lock: null }); // không rõ hàng chính: không tự bỏ dù đơn có hàng dưới 24 tháng
  });
  it('quà của cả đơn: chỉ bỏ khi đơn có hàng dưới 24 tháng', () => {
    expect([true, false].map((has) => reviewLine({ ...free, gift: { scope: 'order' } }, has))).toEqual([{ send: false, lock: 'under24_order' }, { send: true, lock: null }]);
  });
  it('dòng 0 đồng khác: bật tắt được, nhớ lần trước; dòng có tiền luôn gửi', () => {
    expect(reviewLine({ ...free, skipped: true }, false)).toEqual({ send: false, lock: null });
    expect(reviewLine({ gross: '45000', sendTax: true, skipped: true }, false)).toEqual({ send: true, lock: 'paid' });
  });
});
