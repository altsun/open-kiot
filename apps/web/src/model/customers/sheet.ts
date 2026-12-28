// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 08:51 AM Johnny Chu - Chu Hoàng Anh] L1-KHACH-HANG — MODEL thuần: bảng Excel danh sách khách, đúng cột và thứ tự của open-pos@104b3075:react/src/features/customers/CustomersPage.tsx:40.
import { num, type Cell } from '../stock/sheet';
import type { Customer } from './api';

/** `head` là chữ tám cột; `when` đổi giờ mua gần nhất ra chữ hiển thị. */
export const customerSheet = (rows: readonly Customer[], head: readonly string[], when: (iso: string) => string): Cell[][] => [
  [...head],
  ...rows.map((c, i): Cell[] => [num(String(i + 1)), c.name, c.phone, c.tier ?? '', num(String(c.order_count)), c.last_order_at ? when(c.last_order_at) : '', c.email, c.address]),
];
