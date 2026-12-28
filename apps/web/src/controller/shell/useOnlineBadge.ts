// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 05:58 PM Johnny Chu - Chu Hoàng Anh] L2-ONLINE-TAB — CONTROLLER số trên tab ghim Đơn online và lời báo khi khách vừa phản hồi, hỏi máy chủ mỗi 30 giây cả khi đang ở màn khác. PORT open-pos@104b3075:react/src/api/hooks/online.ts (useOnlineBadge).
import { useEffect, useState, useSyncExternalStore } from 'react';
import type { KeyedCall } from '../../model/http';
import { onlineApi } from '../../model/online/api';
import { saleApi } from '../../model/sale/api';
import { POLL_MS } from '../online/useOnline';
import { chime, onlineCounts } from '../online/counts';
import { COUNTER_EVENT, readLast } from '../sale/useCounter';

const NEWS_MS = 15_000;
export interface OnlineBadge { todo: number; /** Số đơn khách vừa phản hồi, đang báo; 0 = không báo. */ news: number; hideNews: () => void }
/** `ask`: tab này tự hỏi máy chủ; màn Đơn online đang mở thì màn đó hỏi, ở đây chỉ hiện số. Chưa biết quầy, không có quyền hay mất mạng thì không hiện số. */
export function useOnlineBadge(call: KeyedCall, on: boolean, ask: boolean): OnlineBadge {
  const counts = useSyncExternalStore(onlineCounts.subscribe, onlineCounts.now, () => null), [news, setNews] = useState({ n: 0 });
  useEffect(() => {
    if (!on || !ask) { setNews({ n: 0 }); return; }
    let off = false, turn = 0;
    const api = onlineApi(call), sale = saleApi(call), who = Promise.all([sale.me(), sale.counters()]);
    const run = async () => {
      if (document.visibilityState !== 'visible') return;
      const mine = ++turn; // đổi quầy giữa chừng: chỉ lượt hỏi mới nhất được ghi
      try {
        const [i, list] = await who, last = readLast(i), quay = list.find((c) => c.code === last)?.code ?? (list.length === 1 ? list[0]!.code : null);
        if (!quay) return onlineCounts.clear();
        const { counts: c } = await api.list(quay, 'open', '');
        if (off || mine !== turn) return;
        const more = onlineCounts.put(quay, c);
        if (more > 0) { setNews({ n: more }); chime(); }
      } catch { /* nuot-loi: tab chỉ mất số; màn Đơn online mới là nơi báo lỗi */ if (!off && mine === turn) onlineCounts.clear(); }
    };
    void run();
    const id = setInterval(() => void run(), POLL_MS), back = () => void run();
    document.addEventListener('visibilitychange', back); addEventListener(COUNTER_EVENT, back);
    return () => { off = true; clearInterval(id); document.removeEventListener('visibilitychange', back); removeEventListener(COUNTER_EVENT, back); };
  }, [call, on, ask]);
  useEffect(() => { if (!news.n) return; const id = setTimeout(() => setNews({ n: 0 }), NEWS_MS); return () => clearTimeout(id); }, [news]);
  return { todo: on ? counts?.todo ?? 0 : 0, news: news.n, hideNews: () => setNews({ n: 0 }) };
}
