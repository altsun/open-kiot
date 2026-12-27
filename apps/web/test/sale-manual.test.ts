// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 12:13 PM Johnny Chu - Chu Hoàng Anh] L1-KHACH — giảm tay, quà tay, khách và ghi nợ trong giỏ; đối chiếu với kernel mà máy chủ dùng (quoteSale, settlePayments, resolveBuyer).
import { describe, expect, it } from 'vitest';
import { quoteSale, resolveBuyer, settlePayments, type SaleItem } from '@open-kiot/retail-kernel';
import { activeTab, addItem, emptyCart, putAttempt, resetTab, setQty, type CartState, type FoundItem } from '../src/model/sale/cart';
import { newAttempt, saleLines } from '../src/model/sale/attempt';
import { canOwe, cartCustomerOf, customerOf, fullPhone, partnerFields, setCustomer } from '../src/model/sale/customer';
import { addGift, cleanReason, discountOf, setDiscount } from '../src/model/sale/manual';
import { owedCashParts } from '../src/model/sale/split';

let n = 0;
const env = { now: 1000, id: () => `id${++n}` };
const TA: FoundItem = { item_id: 'ta', sku: 'TA', barcodes: [], name: 'Tã', tax_code: 'R10', qty_available: '50', units: [{ unit: 'Gói', ratio: '1', price_gross: '215000' }] };
const ITEM: SaleItem = { itemId: 'ta', sku: 'TA', name: 'Tã', taxCode: 'R10', isMain: false, units: [{ unit: 'Gói', ratio: '1' }], shopPrices: { 'Gói': '215000' }, companyPrices: {} };
const start = () => addItem(emptyCart(env), TA, env);
const line = (s: CartState, i = 0) => activeTab(s).lines[i]!;
/** Số của máy chủ cho đúng giỏ này. */
const quote = (s: CartState) => quoteSale(saleLines(activeTab(s)).map((l) => ({ lineKey: l.line_key, itemId: l.item_id, unit: l.unit, qty: l.qty, discountGross: l.discount_gross, isGift: l.is_gift })), new Map([['ta', ITEM]]));

describe('L1-KHACH giảm tay', () => {
  it('giảm theo % và theo tiền: máy chủ ra đúng thành tiền của OpenPOS (tròn đồng sau giảm)', () => {
    const s = setQty(start(), line(start()).key, '3', env);
    const k = line(s).key;
    const s3 = setQty(s, k, '3', env);
    const pct = setDiscount(s3, k, { kind: 'percent', value: '7.5' }, 'khách VIP', env);
    expect(quote(pct).totals.total).toBe(String(Math.round(645000 * (1 - 0.075))));
    expect(saleLines(activeTab(pct))[0]).toMatchObject({ discount_gross: '48375', manual_reason: 'khách VIP' });
    expect(quote(setDiscount(s3, k, { kind: 'amount', value: '45000' }, 'móp hộp', env)).totals.total).toBe('600000');
  });
  it('thiếu lý do, quá 200 ký tự, % ngoài khoảng, giảm quá tiền dòng: không đổi giỏ', () => {
    const s = start(), k = line(s).key;
    for (const r of [undefined, '', '   ', 'x'.repeat(201)]) expect(setDiscount(s, k, { kind: 'percent', value: '10' }, r, env)).toBe(s);
    for (const d of [{ kind: 'percent', value: '0' }, { kind: 'percent', value: '100.01' }, { kind: 'amount', value: '215001' }, { kind: 'amount', value: 'abc' }] as const) expect(setDiscount(s, k, d, 'có lý do', env)).toBe(s);
    expect(cleanReason('  khai   trương ')).toBe('khai trương');
  });
  it('bớt số lượng sau khi giảm theo tiền thì không giảm quá tiền dòng; bỏ giảm là bỏ cả lý do', () => {
    let s = setQty(start(), 'không có', '2', env);
    const k = line(s).key;
    s = setDiscount(setQty(s, k, '2', env), k, { kind: 'amount', value: '300000' }, 'thanh lý', env);
    expect(discountOf(line(setQty(s, k, '1', env)))).toBe('215000');
    expect(saleLines(activeTab(setDiscount(s, k, null, undefined, env)))[0]).toEqual({ line_key: k, item_id: 'ta', unit: 'Gói', qty: '2' });
  });
  it('quét lại cùng mã: dòng giảm tay và dòng quà không cộng dồn, ra dòng mới', () => {
    let s = start();
    s = setDiscount(s, line(s).key, { kind: 'percent', value: '10' }, 'VIP', env);
    s = addItem(addItem(addGift(s, TA, { unit: 'Gói', qty: '1', reason: 'khai trương' }, env), TA, env), TA, env);
    expect(activeTab(s).lines.map((l) => [Boolean(l.discount), Boolean(l.gift), l.qty])).toEqual([[true, false, '1'], [false, true, '1'], [false, false, '2']]);
  });
  it('quà tay: dòng 0đ có lý do, máy chủ không tính tiền; thiếu lý do thì không thêm', () => {
    const s = addGift(start(), TA, { unit: 'Gói', qty: '2', reason: 'khai trương' }, env);
    expect(saleLines(activeTab(s))[1]).toMatchObject({ is_gift: true, qty: '2', manual_reason: 'khai trương' });
    expect(quote(s).totals.total).toBe('215000');
    expect(addGift(s, TA, { unit: 'Gói', qty: '2', reason: ' ' }, env)).toBe(s);
  });
});

describe('L1-KHACH khách và ghi nợ', () => {
  const tab = (s: CartState) => activeTab(s);
  it('khách mới gửi tên + SĐT để máy chủ lấy SĐT làm mã; khách danh mục gửi mã; khách lẻ không gửi gì', () => {
    const moi = partnerFields({ name: ' Chị Hoa ', phone: '0900 000 123' });
    expect(resolveBuyer({ name: moi.partner_name, phone: moi.partner_phone, debt: '0' }, null)).toEqual({ code: '0900000123', name: 'Chị Hoa', phone: '0900000123' });
    expect(partnerFields({ code: 'KH01', name: 'Cô Ba', phone: '' })).toEqual({ partner_code: 'KH01', partner_name: 'Cô Ba' });
    expect(partnerFields(undefined)).toEqual({});
    expect([fullPhone('84900000123'), fullPhone('090000012'), canOwe({ name: '', phone: '0900000123' }), canOwe({ name: 'A', phone: '0900000123' })]).toEqual(['0900000123', null, false, true]);
  });
  it('ghi nợ phần thiếu: thu + nợ = tổng theo luật máy chủ; đưa 0 đồng thì không có dòng thu', () => {
    const s = start();
    const a = newAttempt('Q1', tab(s), owedCashParts('15000'), '215000', env, { amount: '200000', customer: { name: 'Hoa', phone: '0900000123' } });
    expect(a.body).toMatchObject({ debt: '200000', partner_name: 'Hoa', partner_phone: '0900000123', payments: [{ method: 'TM', amount: '15000' }] });
    expect(settlePayments('215000', a.body.payments, a.body.debt)).toMatchObject({ paidTotal: '15000', debt: '200000', change: '0' });
    expect(settlePayments('215000', owedCashParts('0'), '215000')).toMatchObject({ paidTotal: '0', paymentStatus: 'unpaid' });
  });
  it('bán tiếp: khách mã trùng SĐT chỉ mang tên + SĐT, khách danh mục giữ mã, khách lẻ không mang gì', () => {
    // khách chỉ có trên đơn cũ: máy chủ chưa có mã trong danh mục, gửi tên + SĐT
    expect(cartCustomerOf({ code: '0900000222', name: 'Tư', phone: '0900000222', in_catalog: false })).toEqual({ name: 'Tư', phone: '0900000222', saved: true });
    // Khách thêm ở quầy, chưa mua đơn nào: máy chủ đã biết nên sửa được, hỏi được điểm; SĐT vừa kiểm mà chưa có ai thì chưa
    expect(cartCustomerOf({ code: '0900000333', name: 'Ba', phone: '0900000333', in_catalog: false })).toEqual({ name: 'Ba', phone: '0900000333', saved: true });
    expect(cartCustomerOf({ code: '0900000333', name: 'Ba', phone: '0900000333', in_catalog: false, isNew: true })).toEqual({ name: 'Ba', phone: '0900000333' });
    expect(cartCustomerOf({ code: '0900000222', name: 'Tư', phone: '', in_catalog: true })).toEqual({ code: '0900000222', name: 'Tư', phone: '0900000222', saved: true });
    expect(customerOf({ partner_code: '0900000222', partner_name: 'Tư', partner_phone: '0900000222' })).toEqual({ name: 'Tư', phone: '0900000222', saved: true });
    expect(customerOf({ partner_code: 'KH-HOA', partner_name: 'Hoa', partner_phone: '0900000111' })).toEqual({ code: 'KH-HOA', name: 'Hoa', phone: '0900000111', saved: true });
    expect(customerOf({ partner_code: 'KHACH-LE', partner_name: '', partner_phone: '' })).toBeUndefined();
  });
  it('hoá đơn chờ xác nhận không đổi khách được; bán xong hoá đơn mới về khách lẻ', () => {
    const s = setCustomer(start(), { name: 'Hoa', phone: '0900000123' });
    const cho = putAttempt(s, tab(s).id, newAttempt('Q1', tab(s), [], '215000', env));
    expect(setCustomer(cho, undefined)).toBe(cho);
    expect(tab(cho).attempt!.body.partner_name).toBe('Hoa');
    expect(tab(resetTab(cho, tab(cho).id, env)).customer).toBeUndefined();
  });
});
