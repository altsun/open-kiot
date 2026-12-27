// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer kernel
// [2026-12-27 01:13 PM Johnny Chu - Chu Hoàng Anh] L2-KM2 — đưa khuyến mại vào dòng đơn: tách món rẻ nhất, không giảm quá tiền phần còn bán, dòng quà giá 0.
import { describe, expect, it } from 'vitest';
import { promoOrderLines, type PromoGift, type PromoOutcome } from '../src/index.js';

const P = (programId: string, viaCoupon = false) => ({ programId, code: `C${programId}`, name: `N${programId}`, viaCoupon, discount: '0' });
const gift = (o: Partial<PromoGift>): PromoGift => ({ key: 'g', programId: '1', sku: 'Q', unit: '', unitRatio: '1', qty: '1', entitled: '1', buySku: '', ...o });
const run = (o: Partial<PromoOutcome>, qty = '2') => promoOrderLines([{ lineKey: 'a', itemId: 'A', qty }], new Map([['a', { lineKey: 'a', itemId: 'A', unit: 'Chai', unitRatio: '1', unitPriceGross: '30000' }]]),
  { rows: [], selected: [], applied: [P('1'), P('2', true)], couponErrors: {}, lineDiscounts: {}, gifts: [], bundles: [], hints: [], ...o }, (sku) => `ID-${sku}`);

describe('L2-KM2 dòng đơn sau khuyến mại', () => {
  it('khoản giảm ghi vào dòng và tách theo chương trình', () => {
    const r = run({ lineDiscounts: { a: { total: '7000', programs: [{ programId: '1', amount: '5000' }, { programId: '2', amount: '2000' }] } } });
    expect(r.lines).toEqual([{ lineKey: 'a', itemId: 'A', qty: '2', discountGross: '7000' }]);
    expect(r.uses.map((u) => [u.programId, u.discount, u.viaCoupon, u.giftKey])).toEqual([['1', '5000', false, ''], ['2', '2000', true, '']]);
  });

  it('tách món rẻ nhất: khoản giảm không quá tiền phần còn bán, chương trình sau nhận phần còn lại; cả dòng thành quà thì bỏ dòng bán', () => {
    const lineDiscounts = { a: { total: '50000', programs: [{ programId: '1', amount: '20000' }, { programId: '2', amount: '30000' }] } }, gifts = [gift({ sku: 'A', unit: 'Chai', sourceLineKey: 'a' })];
    const r = run({ lineDiscounts, gifts });
    expect(r.lines).toEqual([{ lineKey: 'a', itemId: 'A', qty: '1', discountGross: '30000' }, { lineKey: 'KM-1', itemId: 'A', unit: 'Chai', qty: '1', isGift: true }]);
    expect(r.uses.map((u) => u.discount)).toEqual(['20000', '10000', '0']);
    expect(run({ lineDiscounts, gifts }, '1').lines.map((l) => l.lineKey)).toEqual(['KM-1']);
  });

  it('quà ngoài giỏ: ĐVT gốc khi luật không nêu, bỏ suất đã hạ về 0', () => {
    const r = run({ gifts: [gift({ key: 'x', qty: '0' }), gift({ key: 'y', qty: '3', unit: 'Hộp', buySku: 'A' }), gift({ key: 'z' })] });
    expect(r.lines.slice(1)).toEqual([{ lineKey: 'KM-1', itemId: 'ID-Q', unit: 'Hộp', qty: '3', isGift: true }, { lineKey: 'KM-2', itemId: 'ID-Q', qty: '1', isGift: true }]);
    expect(r.uses.map((u) => [u.lineKey, u.giftKey, u.buySku])).toEqual([['KM-1', 'y', 'A'], ['KM-2', 'z', '']]);
  });
});
