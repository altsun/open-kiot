// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 06:50 PM Johnny Chu - Chu Hoàng Anh] P5-KHL — luật tiền và luật kiểm giỏ của hệ cũ, mỗi luật một ca. Số lấy từ open-pos@104b3075:react/packages/pos-core/src/{money,cart,verify}.ts và phần chú thích của các hàm đó.
import { describe, expect, it } from 'vitest';
import { DecimalError, priceLine, sumLines } from '@open-kiot/retail-kernel';
import { activeTab, addItem, addTab, emptyCart, setQty, setUnit, type CartState, type FoundItem } from '../src/model/sale/cart';
import { addGift, discountOf, setDiscount } from '../src/model/sale/manual';
import { showQty } from '../src/model/sale/money';
import { seePrices } from '../src/model/sale/reprice';
import { verifyCart } from '../src/model/sale/verify';

let n = 0;
const env = { now: 1, id: () => `k${++n}` };
const item = (price: string, x: Partial<FoundItem> = {}): FoundItem => ({ item_id: 'a', sku: 'A', barcodes: [], name: 'A', tax_code: 'R08', qty_available: '100', units: [{ unit: 'Lon', ratio: '1', price_gross: price }, { unit: 'Lốc', ratio: '4', price_gross: String(Number(price) * 4) }], ...x });
const firstKey = (s: CartState) => activeTab(s).lines[0]!.key;
/** Giảm tay `pct`% một món rồi tính như máy chủ. */
const less = (price: string, pct: string, taxRate = '10') => {
  const s = addItem(emptyCart(env), item(price), env), t = setDiscount(s, firstKey(s), { kind: 'percent', value: pct }, 'khách quen', env), discountGross = discountOf(activeTab(t).lines[0]!);
  return { discountGross, ...priceLine({ unitPriceGross: price, unitQty: '1', discountGross, taxRate }) };
};

describe('P5-KHL luật tiền', () => {
  it('mọi số tiền của dòng và của đơn là số nguyên đồng, nửa đồng làm tròn lên; số không đọc được thì báo lỗi', () => {
    expect(['0.49', '0.5', '1.5', '2.5', '1234.56'].map((p) => priceLine({ unitPriceGross: p, unitQty: '1', taxRate: '0' }).gross)).toEqual(['0', '1', '2', '3', '1235']);
    const lines = Array.from({ length: 300 }, (_, i) => priceLine({ unitPriceGross: `${1000 + i * 37}.${String(i % 100).padStart(2, '0')}`, unitQty: `${1 + (i % 4)}.${i % 10}`, discountGross: `${i}.25`, taxRate: ['KCT', '0', '5', '8', '10'][i % 5]! }));
    const sum = sumLines(lines);
    for (const v of [...lines.flatMap((l) => [l.gross, l.net, l.tax]), sum.total, sum.beforeTax, sum.tax]) expect(v).toMatch(/^\d+$/);
    expect(BigInt(sum.beforeTax) + BigInt(sum.tax)).toBe(BigInt(sum.total));
    for (const bad of ['NaN', 'Infinity', '-Infinity', '', 'abc']) expect(() => priceLine({ unitPriceGross: bad, unitQty: '1', taxRate: '8' })).toThrow(DecimalError);
  });
  it('số lượng hiện tối đa 3 chữ số lẻ, bỏ số 0 thừa; 0,3 không thành 0', () => {
    expect(['0.3', '1.5000', '2.0000', '0.1234', '1234.5'].map((v) => showQty(v, { locale: 'vi-VN' }))).toEqual(['0,3', '1,5', '2', '0,123', '1.234,5']);
  });
  it('giảm tay kẹp trong khoảng 0 tới tiền dòng; tiền sau giảm giữ số lẻ tới lúc tách thuế', () => {
    expect([less('5500', '7.5').discountGross, less('5500', '100').gross]).toEqual(['412.5', '0']);
    const s = setQty(addItem(emptyCart(env), item('5000'), env), firstKey(addItem(emptyCart(env), item('5000'), env)), '1', env), two = setQty(s, firstKey(s), '2', env);
    const cut = setDiscount(two, firstKey(two), { kind: 'amount', value: '9000' }, 'móp hộp', env);
    expect([discountOf(activeTab(cut).lines[0]!), discountOf(activeTab(setQty(cut, firstKey(cut), '1', env)).lines[0]!)]).toEqual(['9000', '5000']);
    // 5.523 giảm 80% còn 1.104,6: chưa thuế là 1.004 (tính từ 1.104,6), không phải 1.005 (tính từ 1.105)
    expect(less('5523', '80')).toMatchObject({ gross: '1105', net: '1004', tax: '101' });
  });
  it('làm tròn thành tiền sau giảm, không làm tròn tiền giảm: 5.500 giảm 7,5% là 5.088', () => {
    expect(less('5500', '7.5').gross).toBe('5088'); // làm tròn tiền giảm 412,5 thành 413 thì ra 5.087
  });
});

describe('P5-KHL luật kiểm giỏ', () => {
  const seen = (s: CartState) => seePrices(s, s.activeId, activeTab(s).lines.map((l) => ({ line_key: l.key, unit: l.unit, unit_price_gross: '5500', tax_code: 'R08' }))).state;
  const check = (s: CartState, f: FoundItem) => verifyCart(s, s.activeId, [f], true).report;
  it('thuế suất mới ghi đè và báo; vừa bị xoá thuế thì chặn; dòng quà đổi thuế không báo', () => {
    const sale = seen(addItem(emptyCart(env), item('5500'), env)), gift = addGift(emptyCart(env), item('5500'), { unit: 'Lon', qty: '1', reason: 'khai trương' }, env);
    expect(check(sale, item('5500', { tax_code: 'R10' }))).toMatchObject({ blockers: [], changes: [{ code: 'tax', params: { from: 'R08', to: 'R10' } }] });
    expect(activeTab(verifyCart(sale, sale.activeId, [item('5500', { tax_code: 'R10' })], true).state).lines[0]!.seen!.tax).toBe('R10');
    expect(check(sale, item('5500', { tax_code: null })).blockers.map((b) => b.code)).toEqual(['no_tax']);
    expect(check(gift, item('5500', { tax_code: 'R10' }))).toEqual({ blockers: [], changes: [] });
  });
  it('tồn xét trước đơn vị và giá: đã hết phần bán được thì chỉ báo tồn, dù đơn vị và giá cũng vừa đổi', () => {
    const base = addItem(emptyCart(env), item('5500'), env), s = seen(setQty(setUnit(base, firstKey(base), 'Lốc', env), firstKey(base), '2', env));
    const moi = (stock: string) => item('9999', { qty_available: stock, units: [{ unit: 'Hộp', ratio: '1', price_gross: '9999' }] });
    expect(check(s, moi('0'))).toMatchObject({ changes: [], blockers: [{ code: 'out' }] });
    const other = addItem(addTab(s, env), item('5500'), env);
    expect(check(other, moi('8'))).toMatchObject({ changes: [], blockers: [{ code: 'held_tabs', params: { stock: '8', held: '8' } }] });
    const twice = addGift(s, item('5500'), { unit: 'Lốc', qty: '2', reason: 'mẫu' }, env);
    expect(check(twice, moi('8')).blockers[0]).toMatchObject({ code: 'held_same', params: { stock: '8', need: '16' } });
    // còn 1 sau khi trừ hoá đơn khác giữ 8 và dòng quà 8: bán được đúng 1
    const both = addGift(addItem(addTab(s, env), item('5500'), env), item('5500'), { unit: 'Lốc', qty: '2', reason: 'mẫu' }, env);
    expect(check(both, item('5500', { qty_available: '17' }))).toEqual({ blockers: [], changes: [] });
    expect(check(both, item('5500', { qty_available: '16' })).blockers.map((b) => b.code)).toContain('held_same');
  });
});
