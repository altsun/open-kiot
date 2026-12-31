// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-31 09:29 PM Johnny Chu - Chu Hoàng Anh] L1-GIAO-DIEN — khối chờ dùng State của ui-kit.
// [2026-12-28 02:48 AM Johnny Chu - Chu Hoàng Anh] L4-VAO-MAY-BAN — VIEW cổng khung quản trị: người bán gõ địa chỉ quản trị thì về màn bán. Máy chủ vẫn chặn từng việc theo quyền.
import { useEffect, useMemo, useState } from 'react';
import { canUseAdmin } from '../model/admin-access';
import type { KeyedCall } from '../model/http';
import { SALE_HASH } from '../model/route';
import { saleApi, type Identity } from '../model/sale/api';
import { vi } from '../i18n/vi';
import { App } from './App';
import { Waiting } from './shell/Waiting';

export function AdminGate({ call, identity, onSignedOut }: { call: KeyedCall; identity?: Identity; onSignedOut?: () => void }) {
  const api = useMemo(() => saleApi(call), [call]);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    let off = false;
    Promise.resolve(identity ?? api.me()).then((i) => { if (off) return; if (canUseAdmin(i.permissions)) setOpen(true); else location.replace(SALE_HASH); },
      () => { if (!off) setOpen(true); }); // không hỏi được quyền: khung quản trị tự báo lỗi, máy chủ vẫn chặn
    return () => { off = true; };
  }, [api, identity]);
  return open ? <App call={call} onSignedOut={onSignedOut} /> : <Waiting text={vi.loading} />;
}
