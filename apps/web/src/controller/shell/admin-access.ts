// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 03:57 AM Johnny Chu - Chu Hoàng Anh] L4-VAO-MAY-BAN — CONTROLLER: người đang đăng nhập có vào được khung quản trị không. Root hỏi một lần mỗi lần đăng nhập; menu Quản trị đọc để không mời người bán vào chỗ sẽ bị đưa về.
import { createContext, useEffect, useState } from 'react';
import { canUseAdmin } from '../../model/admin-access';
import type { KeyedCall } from '../../model/http';
import { saleApi, type Identity } from '../../model/sale/api';

export const AdminAllowedContext = createContext(false);

/** Chưa biết thì chưa hiện; hỏi không được thì hiện, máy chủ vẫn chặn từng việc. */
export function useAdminAllowed(call: KeyedCall, identity?: Identity): boolean {
  const [allowed, setAllowed] = useState(false);
  useEffect(() => {
    let off = false;
    Promise.resolve(identity ?? saleApi(call).me()).then((i) => { if (!off) setAllowed(canUseAdmin(i.permissions)); }, () => { if (!off) setAllowed(true); });
    return () => { off = true; };
  }, [call, identity]);
  return allowed;
}
