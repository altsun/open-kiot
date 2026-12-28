// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 02:48 AM Johnny Chu - Chu Hoàng Anh] L4-VAO-MAY-BAN — ai được ở khung quản trị, theo đúng quyền của hai vai Kiot.
import { expect, it } from 'vitest';
import { canUseAdmin } from '../src/model/admin-access';

it('người chỉ có quyền bán thì không ở khung quản trị, kể cả khi xem được giá và mặt hàng; quản lý, người xem kế toán thì được', () => {
  expect([[], ['kiot:ban-hang-lap', 'kiot:gia-xem', 'catalog:read'], ['kiot:ban-hang-lap', 'kiot:cau-hinh-xem'], ['kiot:ke-toan-xem'], undefined].map(canUseAdmin)).toEqual([false, false, true, true, true]);
});
