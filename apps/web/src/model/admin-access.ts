// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 02:48 AM Johnny Chu - Chu Hoàng Anh] L4-VAO-MAY-BAN — MODEL: ai được ở khung quản trị. ADAPT open-pos@104b3075:includes/class-tgs-pos-login.php:52 can_use_admin_rule, 81 login_target_rule: người bán không vào khung quản trị, địa chỉ trống hay địa chỉ quản trị đều về máy bán.
/** Có một trong các quyền này thì khung quản trị mới có việc để làm; chỉ xem giá và mặt hàng thì không tính. */
export const ADMIN_PERMISSIONS = ['kiot:cau-hinh-xem', 'kiot:cau-hinh-sua', 'kiot:ke-toan-xem', 'kiot:danh-muc-sua', 'kiot:gia-sua', 'catalog:write'] as const;
/** Không biết quyền (khoá của máy dev) thì để máy chủ quyết. */
export const canUseAdmin = (permissions: readonly string[] | undefined): boolean => permissions === undefined || ADMIN_PERMISSIONS.some((p) => permissions.includes(p));
