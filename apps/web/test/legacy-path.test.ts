// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 02:37 AM Johnny Chu - Chu Hoàng Anh] L1-DUONG-CU — địa chỉ OpenPOS đổi sang màn Kiot: giữ phần hỏi của màn bán, thẻ kho theo mã, phiếu cũ của WordPress, địa chỉ lạ.
import { expect, test } from 'vitest';
import { legacyHash } from '../src/model/legacy-path';

const at = (path: string, search = '', hash = '') => legacyHash(path, search, hash);

test('địa chỉ không thuộc OpenPOS và địa chỉ của Kiot giữ nguyên', () => {
  for (const p of ['/', '/index.html', '/position', '/posts/orders']) expect(at(p)).toBeNull();
  expect(at('/pos/', '', '#/don-hang')).toBeNull();
  expect(at('/pos/orders', '', '#/quy')).toBeNull();
});
test('màn bán giữ nguyên phần hỏi; có hay không có dấu / cuối đều như nhau', () => {
  for (const p of ['/pos', '/pos/', '/pos/sale', '/pos/sale/']) expect(at(p, '?ma-khach=KH1')).toBe('#/ban-hang?ma-khach=KH1');
  expect(at('/pos/orders/')).toBe('#/don-hang');
});
test('thẻ kho mang theo mã hàng', () => {
  expect(at('/pos/stock-card', '?sku=SUA%20900')).toBe('#/kho/the?ma=SUA+900');
  expect(at('/pos/stock-card')).toBe('#/kho/the');
});
test('sửa phiếu của WordPress mở danh sách, không mở form trống; lập mới mở form', () => {
  expect(at('/pos/transfer-request-form')).toBe('#/chuyen-kho?lap=1');
  expect(at('/pos/transfer-request-form', '?edit_po_id=81')).toBe('#/chuyen-kho');
  expect(at('/pos/money-transfer-create')).toBe('#/chuyen-tien?tao=1');
  expect(at('/pos/money-transfer-create', '?edit_ct_id=9')).toBe('#/chuyen-tien');
});
test('địa chỉ lạ không mở nhầm màn khác', () => {
  expect(at('/pos/khong-co')).toBe('#/khong-co');
  expect(at('/pos/constructor')).toBe('#/constructor');
  expect(at('/pos/kiot.quay')).toBe('#/kiot.quay');
});
