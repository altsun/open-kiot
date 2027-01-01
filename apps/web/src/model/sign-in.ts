// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2027-01-01 01:21 AM Johnny Chu - Chu Hoàng Anh] DN-BO-DON-VI — MODEL đăng nhập: bản cài một cửa hàng không hỏi mã đơn vị, máy chủ tự nhận (resolveTenant của lõi). Màn của lõi chỉ ẩn ô khi có mã, nên đưa mã giữ chỗ rồi bỏ nó trước khi gửi.
import type { KeyedCall } from './http';

/** Không phải mã thật và không bao giờ được gửi đi. */
export const ONE_SHOP = '(một cửa hàng)';
export const withoutPlaceholder = (call: KeyedCall): KeyedCall => (id, input, o) => {
  if (input.tenantCode !== ONE_SHOP) return call(id, input, o);
  const { tenantCode: _bo, ...rest } = input;
  return call(id, rest, o);
};
