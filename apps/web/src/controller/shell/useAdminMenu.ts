// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 07:41 PM Johnny Chu - Chu Hoàng Anh] L1-KHUNG — CONTROLLER nhóm màn quản trị cho menu đầu trang: đọc core.meta.menu (máy chủ đã lọc quyền) khi mở menu lần đầu.
import { useEffect, useState } from 'react';
import type { KeyedCall } from '../../model/http';
import type { MenuGroup } from '../useShell';

/** null = đang tải; hỏng thì để trống, trang quản trị vẫn mở được bằng liên kết đầu menu. */
export function useAdminMenu(call: KeyedCall, open: boolean): MenuGroup[] | null {
  const [groups, setGroups] = useState<MenuGroup[] | null>(null);
  useEffect(() => {
    if (!open || groups?.length) return;
    let off = false;
    call('core.meta.menu', {}).then((m) => { if (!off) setGroups((m as { groups: MenuGroup[] }).groups); }, () => { if (!off) setGroups([]); });
    return () => { off = true; };
  }, [call, open]); // eslint-disable-line react-hooks/exhaustive-deps
  return groups;
}
