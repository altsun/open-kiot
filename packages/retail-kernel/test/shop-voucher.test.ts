// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer kernel
// [[2026-12-27 05:48 PM Johnny Chu - Chu Hoàng Anh] L2-VOUCHER Johnny Chu - Chu Hoàng Anh] L2-VOUCHER — voucher cửa hàng và voucher hãng (thuần).
import { describe, expect, it } from 'vitest';
import { autoCampaigns, keepsVoucher, planShopVouchers, qualifyingQty, shopVoucherBlock, voucherExpiry, type ShopLine, type VoucherCampaign, type VoucherCode } from '../src/index.js';

const DOT = (o: Partial<VoucherCampaign> = {}): VoucherCampaign => ({ id: '1', name: 'Tết', status: 'active', issuer: 'shop', paymentMethod: '', kind: 'cash', items: [], branches: [], minOrder: '0', perCustomer: 0,
  validFrom: '2026-12-01', validTo: '2026-12-31', validDays: 0, autoRule: null, type: 'amount', value: '50000', max: '0', ...o });
const MA = (o: Partial<VoucherCode> = {}): VoucherCode => ({ code: 'V1', status: 'active', phone: '0977000001', partnerCode: 'KH1', expiresOn: '2026-12-31', usedIn: '', ...o });
const DON = { customer: '0977000001', phone: '0977000001', branch: 'CN1', date: '2026-12-27', total: '100000' };
const dong = (...g: number[]): ShopLine[] => g.map((x, i) => ({ lineKey: String(i + 1), sku: `S${i + 1}`, itemId: `I${i + 1}`, gross: String(x), qtyBase: '2' }));
const V = (...c: Partial<VoucherCampaign>[]) => c.map((x, i) => ({ code: `V${i + 1}`, campaign: DOT({ id: String(i + 1), ...x }) }));
const xem = (r: ReturnType<typeof planShopVouchers>) => ({ uses: r.uses.map((u) => [u.code, u.amount]), giam: Object.fromEntries(r.discounts), paid: r.paid, loi: Object.fromEntries(r.errors) });

describe('L2-VOUCHER mã dùng được không', () => {
  const kiem = (v: Partial<VoucherCode>, c: Partial<VoucherCampaign> = {}, o: Partial<typeof DON> = {}, used = 0) => shopVoucherBlock(MA(v), DOT(c), { ...DON, ...o }, dong(100000), used);
  it('đúng khách theo SĐT hoặc mã khách; mã lô ai cầm cũng dùng', () => {
    expect([kiem({}), kiem({}, {}, { phone: '0900000000', customer: 'KH1' }), kiem({ phone: '' }, {}, { phone: '0900000000' })]).toEqual(['', '', '']);
    expect([kiem({}, {}, { phone: '0900000000', customer: 'KH2' }), kiem({ partnerCode: '' }, {}, { phone: '0900000000', customer: '' })]).toEqual(['VOUCHER_NOT_OWNER', 'VOUCHER_NOT_OWNER']);
  });

  it('đã dùng, thu hồi, đợt ngừng, chưa tới ngày, hết hạn, khác cửa hàng, quá số mã mỗi khách, đơn chưa đủ, không có hàng áp dụng', () => {
    expect([kiem({ status: 'used' }), kiem({ status: 'revoked' }), kiem({}, { status: 'stopped' }), kiem({}, {}, { date: '2026-11-30' }), kiem({ expiresOn: '2026-12-26' }), kiem({ expiresOn: '2026-12-27' })])
      .toEqual(['VOUCHER_USED', 'VOUCHER_REVOKED', 'VOUCHER_REVOKED', 'VOUCHER_NOT_STARTED', 'VOUCHER_EXPIRED', '']);
    expect([kiem({}, { branches: ['CN2'] }), kiem({}, { branches: ['CN1'] }), kiem({}, { perCustomer: 2 }, {}, 2), kiem({}, { perCustomer: 2 }, {}, 1), kiem({}, { minOrder: '100001' }), kiem({}, { minOrder: '100000' })])
      .toEqual(['VOUCHER_BRANCH', '', 'VOUCHER_LIMIT', '', 'VOUCHER_MIN_ORDER', '']);
    expect([kiem({}, { kind: 'next_purchase', items: ['I9'] }), kiem({}, { kind: 'next_purchase', items: ['I1'] })]).toEqual(['VOUCHER_NOT_APPLICABLE', '']);
  });
});

describe('L2-VOUCHER tiền trừ', () => {
  it('voucher cửa hàng chia vào dòng áp dụng, tối đa phần còn lại; mã sau không còn gì để trừ thì báo', () => {
    expect(xem(planShopVouchers(dong(30000, 70000), V({}, { value: '80000' }, {})))).toEqual({ uses: [['V1', '50000'], ['V2', '50000']], giam: { 1: '30000', 2: '70000' }, paid: '0', loi: { V3: 'VOUCHER_NO_ROOM' } });
    expect(xem(planShopVouchers(dong(30000, 70000), V({ kind: 'next_purchase', items: ['I1'] })))).toEqual({ uses: [['V1', '30000']], giam: { 1: '30000' }, paid: '0', loi: {} });
  });

  it('phần trăm tính trên tiền trước mọi voucher, tròn nửa lên, kẹp mức tối đa', () => {
    const r = planShopVouchers(dong(100005), V({ value: '50000' }, { type: 'percent', value: '10' }, { type: 'percent', value: '10', max: '5000' }));
    expect(xem(r)).toEqual({ uses: [['V1', '50000'], ['V2', '10001'], ['V3', '5000']], giam: { 1: '65001' }, paid: '0', loi: {} });
  });

  it('voucher hãng là một dòng thanh toán, trừ sau voucher cửa hàng dù đứng trước; thiếu hình thức thì không dùng', () => {
    const r = planShopVouchers(dong(100000, 20000), V({ issuer: 'brand', paymentMethod: 'VC-HANG', value: '90000' }, { value: '50000' }, { issuer: 'brand', paymentMethod: 'VC-HANG', value: '10000' }, { issuer: 'brand' }));
    expect(xem(r)).toEqual({ uses: [['V2', '50000'], ['V1', '70000']], giam: { 1: '41667', 2: '8333' }, paid: '70000', loi: { V3: 'VOUCHER_NO_ROOM', V4: 'VOUCHER_NO_METHOD' } });
    expect(xem(planShopVouchers(dong(100000, 20000), V({ issuer: 'brand', paymentMethod: 'H', value: '90000', kind: 'next_purchase', items: ['I2'] }))).uses).toEqual([['V1', '20000']]);
  });
});

describe('L2-VOUCHER phát và thu hồi', () => {
  it('hạn của mã: sớm hơn giữa số ngày dùng (tính cả ngày phát) và ngày hết hạn của đợt', () => {
    expect([voucherExpiry({ validTo: '2026-12-31', validDays: 3 }, '2026-12-27'), voucherExpiry({ validTo: '2026-12-28', validDays: 3 }, '2026-12-27'), voucherExpiry({ validTo: null, validDays: 1 }, '2026-12-27'), voucherExpiry({ validTo: null, validDays: 0 }, '2026-12-27')])
      .toEqual(['2026-12-29', '2026-12-28', '2026-12-27', null]);
  });

  it('tự phát khi mua đủ số lượng của các mặt hàng khai; dòng 0đ không tính; ngoài hạn, khác cửa hàng thì không', () => {
    const c = DOT({ autoRule: { items: ['I1', 'I2'], min_qty: '4', branches: [] } }), co = (o: Partial<VoucherCampaign>, d = {}, l = dong(1, 1)) => autoCampaigns([{ ...c, ...o }], { ...DON, ...d }, l).length;
    expect([co({}), co({}, {}, dong(1, 0)), co({ status: 'stopped' }), co({}, { date: '2027-01-01' }), co({ autoRule: { ...c.autoRule!, branches: ['CN2'] } }), co({ autoRule: null })]).toEqual([1, 0, 0, 0, 0, 0]);
    expect([qualifyingQty(c.autoRule!, dong(1, 1, 1)), keepsVoucher('4', '0', '4'), keepsVoucher('4', '0.5', '4')]).toEqual(['4', true, false]);
  });
});
