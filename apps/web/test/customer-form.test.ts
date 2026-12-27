// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 06:25 PM Johnny Chu - Chu Hoàng Anh] L1-KHACH-QUAY — luật hộp Thêm khách / Sửa khách (open-pos react/src/api/customerGateway.ts:32,96) và khách của hoá đơn sau khi lưu.
import { describe, expect, it } from 'vitest';
import type { Customer } from '../src/model/customers/api';
import { checkForm, fieldOf, firstForm, formOf } from '../src/model/customers/form';
import { cartCustomerOf, partnerFields } from '../src/model/sale/customer';

const v = (x: object = {}) => ({ phone: '0912345678', name: 'Hoa', address: '', tax_code: '', email: '', ...x });
const c = (x: Partial<Customer> = {}): Customer => ({ code: 'KH-1', name: 'Hoa', phone: '0912345678', address: '1 Lê Lợi', tax_code: '0101234567', email: 'h@vi-du.test', in_catalog: true, order_count: 0, total_spent: '0', credit_sold: '0', last_order_at: null, ...x });

describe('L1-KHACH-QUAY hộp khách', () => {
  it('chữ đang gõ: giống SĐT thì vào ô SĐT, không thì vào ô tên', () => {
    expect([firstForm('0912 345 678').phone, firstForm(' Chị Hoa ').name, firstForm('12345').name, firstForm('').phone]).toEqual(['0912 345 678', 'Chị Hoa', '12345', '']);
  });
  it('kiểm: SĐT 10 số (nhận +84), tên bắt buộc tới 200, địa chỉ tới 500, MST 10 / 12 / 13 số, email đúng dạng', () => {
    for (const ok of [v(), v({ phone: '+84 912 345 678' }), v({ tax_code: '0101234567' }), v({ tax_code: '012345678901' }), v({ tax_code: '0101234567-001' }), v({ email: 'a@b.vn' }), v({ name: 'x'.repeat(200), address: 'y'.repeat(500) })]) expect(checkForm(ok, true)).toBeNull();
    const bad = [v({ phone: '091234567' }), v({ phone: '09123456789' }), v({ name: '  ' }), v({ name: 'x'.repeat(201) }), v({ address: 'y'.repeat(501) }), v({ tax_code: '01012345678' }), v({ email: 'a@b' })];
    expect(bad.map((x) => checkForm(x, true)?.issue)).toEqual(['phone', 'phone', 'name', 'name_long', 'address', 'tax', 'email']);
    expect(checkForm(v({ phone: 'KH-1' }), false)).toBeNull(); // sửa khách không đụng SĐT
  });
  it('lỗi máy chủ chỉ đúng ô: theo tên ô, SĐT của nhà cung cấp vào ô SĐT, lỗi khác không tô ô nào', () => {
    expect([fieldOf({ details: { field: 'name' } }), fieldOf({ details: { code: 'PARTNER_UNUSABLE' } }), fieldOf({ details: { field: 'birthday' } }), fieldOf(new Error('x'))]).toEqual(['name', 'phone', 'birthday', null]);
  });
  it('khách vào hoá đơn mang địa chỉ, MST, email để xem; gửi kèm đơn vẫn chỉ mã, tên, SĐT; khách mới chưa có hồ sơ thì chưa sửa được', () => {
    expect(formOf(c())).toEqual({ phone: '0912345678', name: 'Hoa', address: '1 Lê Lợi', tax_code: '0101234567', email: 'h@vi-du.test', birthday: '' });
    const x = cartCustomerOf(c());
    expect(x).toEqual({ code: 'KH-1', name: 'Hoa', phone: '0912345678', saved: true, address: '1 Lê Lợi', taxCode: '0101234567', email: 'h@vi-du.test' });
    expect(partnerFields(x)).toEqual({ partner_code: 'KH-1', partner_name: 'Hoa', partner_phone: '0912345678' });
    expect(cartCustomerOf({ ...c({ in_catalog: false }), isNew: true }).saved).toBeUndefined();
    expect(cartCustomerOf(c({ in_catalog: false, order_count: 0 })).saved).toBe(true);
  });
});
