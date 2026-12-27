// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 07:16 PM Johnny Chu - Chu Hoàng Anh] L1-VOUCHER — mã voucher trên hoá đơn: chọn, bỏ, đổi khách; đơn chỉ gửi mã máy chủ đã áp; tổng đơn và phần khách trả; bill; câu lỗi.
import { describe, expect, it } from 'vitest';
import { saleT } from '../src/i18n/sale';
import { buildBills, type BillSource } from '../src/model/print/bill';
import { activeTab, addItem, emptyCart, putAttempt, type FoundItem } from '../src/model/sale/cart';
import { newAttempt } from '../src/model/sale/attempt';
import { setCustomer } from '../src/model/sale/customer';
import { cashierError } from '../src/model/sale/errors';
import { startExchange } from '../src/model/sale/exchange';
import { addVoucher, codeOk, dropVoucher, setVouchers, voucherFields, voucherPay, voucherValue, withoutBrand, type VoucherQuote } from '../src/model/sale/vouchers';

let n = 0;
const env = { now: 1000, id: () => `id${++n}` };
const TA: FoundItem = { item_id: 'ta', sku: 'TA', barcodes: [], name: 'Tã', tax_code: 'R10', qty_available: '50', units: [{ unit: 'Gói', ratio: '1', price_gross: '215000' }] };
const HOA = { code: 'KH1', name: 'Hoa', phone: '0900000111' };
const start = () => setCustomer(addItem(emptyCart(env), TA, env), HOA);
const used = (code: string, issuer: string, amount: string) => ({ code, name: 'Đợt', issuer, amount });
const Q: VoucherQuote = { owned: [], used: [used('CH20', 'shop', '20000'), used('HANG50', 'brand', '50000')], errors: [{ code: 'HET', error: 'VOUCHER_NO_ROOM', message: 'hết tiền để trừ' }], brand_paid: '50000', due: '145000' };

describe('L1-VOUCHER voucher của khách ở màn bán', () => {
  it('mã viết hoa, không trùng, tối đa 10; bỏ được từng mã; không có khách hoặc hoá đơn đang chờ thì không đổi', () => {
    const b = start(), id = b.activeId, two = addVoucher(addVoucher(addVoucher(b, id, ' hang50 '), id, 'HANG50'), id, 'ch20');
    expect(voucherFields(activeTab(two))).toEqual({ vouchers: ['HANG50', 'CH20'] });
    expect(activeTab(dropVoucher(two, id, 'HANG50')).vouchers).toEqual(['CH20']);
    expect(activeTab(setVouchers(b, id, Array.from({ length: 12 }, (_, i) => `MA${i}`))).vouchers).toHaveLength(10);
    const none = addItem(emptyCart(env), TA, env), locked = putAttempt(b, id, newAttempt('Q1', activeTab(b), [], '215000', env));
    expect([addVoucher(none, none.activeId, 'CH20') === none, addVoucher(locked, id, 'CH20') === locked, codeOk('ab'), codeOk('abc')]).toEqual([true, true, false, true]);
  });
  it('voucher gắn khách: đổi khách hay bỏ khách thì bỏ mã đã chọn; sửa tên cùng khách thì giữ', () => {
    const b = start(), s = addVoucher(b, b.activeId, 'CH20');
    expect(activeTab(setCustomer(s, { ...HOA, name: 'Chị Hoa' })).vouchers).toEqual(['CH20']);
    expect(activeTab(setCustomer(s, { code: 'KH2', name: 'Lan', phone: '0900000222' })).vouchers).toBeUndefined();
    expect(activeTab(setCustomer(s, undefined)).vouchers).toBeUndefined();
  });
  it('đơn chỉ gửi mã đã áp, đúng thứ tự chọn; tổng đơn cộng lại phần hãng trả thay và phần đổi hàng', () => {
    const b = start(), t = activeTab(setVouchers(b, b.activeId, ['HANG50', 'HET', 'CH20'])), pay = voucherPay(t, Q);
    expect(pay).toEqual({ codes: ['HANG50', 'CH20'], paid: '50000' });
    const a = newAttempt('Q1', t, [{ method: 'TM', amount: '145000' }], '145000', env, undefined, undefined, undefined, pay);
    expect([a.body.vouchers, a.body.expected_total, a.brandPaid]).toEqual([['HANG50', 'CH20'], '195000', '50000']);
    const x = activeTab(startExchange(emptyCart(env), { part: { sale_no: 'BL-1', lines: [], reason: 'x' }, credit: '100000' }, env));
    expect(newAttempt('Q1', x, [], '45000', env, undefined, undefined, undefined, pay).body.expected_total).toBe('195000');
    expect([voucherPay(t, null), voucherPay(t, { ...Q, used: [] })]).toEqual([undefined, undefined]);
  });
  it('khoản hãng trả tách khỏi tiền khách đưa, dòng voucher thu ngân tự nhập thì giữ; bill in voucher hãng, voucher cửa hàng, mã lần mua sau', () => {
    const tay = { method: 'VOUCHER', amount: '30000', tendered: null }, tm = { method: 'TM', amount: '115000', tendered: '120000' }, hang = { method: 'VOUCHER', amount: '50000', tendered: null };
    expect(withoutBrand([tm, tay, hang], Q.used)).toEqual([tm, tay]);
    const don = { quay: 'Q1', sale_id: 'x', sale_no: 'BL-1', business_date: '2026-12-27', payment_status: 'paid', sale_status: 'confirmed', accounting_status: '', qr: null, lines: [], totals: { before_tax: '0', tax: '0', total: '195000' }, paid_total: '195000', debt: '0', offset: '0', change: '5000',
      payments: [tm, tay, hang], vouchers: { used: Q.used, issued: [{ code: 'LABC', name: 'Biomil', issuer: 'shop', discount_type: 'percent', discount_value: '10', max_discount: '30000', min_order: '0', expires_on: '2026-12-31' }] } } as BillSource;
    const [bill] = buildBills(don, { store: 'A' });
    expect(bill!.payment.map((r) => [r.label, r.value])).toEqual([['Voucher HANG50 (Đợt)', '50.000'], ['Tiền mặt', '115.000'], ['Voucher', '30.000'], ['Khách thanh toán', '150.000'], ['Tiền trả lại khách', '5.000']]);
    expect(bill!.extra!.map((r) => [r.label, r.value])).toEqual([['Voucher CH20 (Đợt)', '−20.000'], ['Voucher lần mua sau Biomil (HSD 31/12/2026)', 'LABC · Giảm 10%, tối đa 30.000đ']]);
  });
  it('mức giảm hiện theo tiền hoặc phần trăm; lỗi máy chủ giữ nguyên câu, kèm hướng xử lý', () => {
    const t = saleT('vi'), v = { discount_type: 'percent', discount_value: '10', max_discount: '0' };
    expect([voucherValue(v, t, {}), voucherValue({ discount_type: 'amount', discount_value: '50000', max_discount: '0' }, t, {})]).toEqual(['Giảm 10%', '50.000đ']);
    const e = (code: string) => cashierError({ status: 409, code: 'CONFLICT', message: `câu của ${code}`, details: { code } }, [], t);
    expect(['VOUCHER_USED', 'VOUCHER_NOT_OWNER', 'VOUCHER_EXPIRED'].map((c) => [e(c).title, e(c).hint])).toEqual([
      ['câu của VOUCHER_USED', 'Đơn chưa được tạo. Bỏ mã voucher rồi thanh toán lại.'], ['câu của VOUCHER_NOT_OWNER', 'Chọn đúng khách được phát voucher.'], ['câu của VOUCHER_EXPIRED', 'Đơn chưa được tạo. Bỏ voucher đó khỏi đơn rồi thanh toán lại.']]);
  });
});
