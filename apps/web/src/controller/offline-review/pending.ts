// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-31 10:30 PM Johnny Chu - Chu Hoàng Anh] P-OFF-DUYET-MAN — CONTROLLER số đơn đang chờ duyệt ở mục menu. Một số chung cho mọi tab: chỉ tab đang xem hỏi máy chủ, mỗi phút một lần; màn duyệt ghi lại ngay khi vừa đọc danh sách.
import { useEffect, useSyncExternalStore } from 'react';
import type { KeyedCall } from '../../model/http';
import { reviewApi } from '../../model/offline-review/api';
import { REFRESH_MS } from '../fund/useFund';

let now = 0;
const listeners = new Set<() => void>();
export const pendingCount = {
  now: () => now,
  put(n: number) { if (n === now) return; now = n; for (const l of listeners) l(); },
  subscribe(l: () => void) { listeners.add(l); return () => { listeners.delete(l); }; },
};

/** `ask`: tab đang xem và người này có quyền duyệt. Không hỏi được thì bỏ số, màn duyệt mới là nơi báo lỗi. */
export function usePendingCount(call: KeyedCall, ask: boolean): number {
  const n = useSyncExternalStore(pendingCount.subscribe, pendingCount.now, () => 0);
  useEffect(() => {
    if (!ask) return;
    let off = false;
    const api = reviewApi(call), run = () => { if (document.visibilityState === 'visible') api.pending().then((x) => { if (!off) pendingCount.put(x); }, () => { if (!off) pendingCount.put(0); }); };
    run();
    const id = setInterval(run, REFRESH_MS);
    document.addEventListener('visibilitychange', run);
    return () => { off = true; clearInterval(id); document.removeEventListener('visibilitychange', run); };
  }, [call, ask]);
  return n;
}
