// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-31 09:29 PM Johnny Chu - Chu Hoàng Anh] L1-GIAO-DIEN — MODEL tên nhóm của menu Quản trị: core.meta.menu chỉ trả mã nhóm (danh-muc, kiot), lõi 0.9.18 chưa có tên.
import type { ShellT } from '@bizcity/web-shell/i18n-core';

/** Nhóm chưa khai tên (module mới của lõi) thì đọc từ mã: bỏ gạch nối, viết hoa chữ đầu; không hiện mã thô. */
export function groupName(group: string, t: ShellT): string {
  const key = `admin_group.${group}`, name = t(key);
  if (name !== key) return name;
  const text = group.replace(/[-_.]+/g, ' ').trim();
  return text ? text[0]!.toUpperCase() + text.slice(1) : t('admin_group_other');
}
