// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 11:49 PM Johnny Chu - Chu Hoàng Anh] L2-ONLINE-MAN — CONTROLLER màn Đơn online: danh sách và chi tiết tự tải lại mỗi 30 giây, tiếng báo khi khách vừa phản hồi, giá tạm tính hỏi máy chủ từng đơn một.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { estimateOf, askOf, type Estimate } from '../../model/online/form';
import { onlineApi, type Filter, type OnlineApi, type OnlineDetail, type OnlineOrder, type OnlineWrite } from '../../model/online/api';
import { newId, type KeyedCall } from '../../model/http';
import { saleApi, type Identity, type SaleApi } from '../../model/sale/api';
import type { SaleSource } from '../../model/sale/extras';
import { useCounter } from '../sale/useCounter';
import { useTabShown } from '../shell/usePageTabs';
import { useFresh } from '../useFresh';
import { chime, onlineCounts } from './counts';

export const POLL_MS = 30_000;
export const DISPATCH_PERMISSION = 'kiot:don-online-chia';
export function useOnlinePage(call: KeyedCall, known?: Identity) {
  const sale = useMemo(() => saleApi(call), [call]), c = useCounter(sale, known);
  return { ...c, sale, api: useMemo(() => onlineApi(call), [call]), canDispatch: Boolean(c.who?.permissions?.includes(DISPATCH_PERMISSION)) };
}
/** Gọi lại đều đặn; tab bị ẩn thì nghỉ, mở lại thì lấy ngay. */
function usePoll(run: () => void) {
  const last = useRef(run), shown = useTabShown(); last.current = run;
  useEffect(() => {
    if (!shown) return; // tab trang đang ẩn: tab ghim hỏi thay
    const tick = () => { if (!document.hidden) last.current(); }, id = setInterval(tick, POLL_MS);
    document.addEventListener('visibilitychange', tick);
    return () => { clearInterval(id); document.removeEventListener('visibilitychange', tick); };
  }, [shown]);
}
export function useOnlineList(api: OnlineApi, quay: string, first: Filter = 'open') {
  const [filter, setFilter] = useState<Filter>(first), [text, setText] = useState(''), [q, setQ] = useState(''), [news, setNews] = useState(false);
  useEffect(() => { const id = setTimeout(() => setQ(text.trim()), 300); return () => clearTimeout(id); }, [text]);
  const list = useFresh(JSON.stringify([quay, filter, q]), () => api.list(quay, filter, q)), counts = list.data?.counts;
  usePoll(list.again);
  useEffect(() => {
    if (counts && onlineCounts.put(quay, counts) > 0) { setNews(true); chime(); }
  }, [counts, quay]);
  useEffect(() => { if (!news) return; const id = setTimeout(() => setNews(false), 15_000); return () => clearTimeout(id); }, [news]);
  return { filter, setFilter: (f: Filter) => { setFilter(f); setNews(false); }, text, setText, news, ...list };
}
export function useOnlineDetail(api: OnlineApi, id: string, onSeen: () => void) {
  const d = useFresh(id, () => api.get(id)), marked = useRef(-1), unseen = d.data?.unseen ?? 0, events = d.data?.events.length ?? 0;
  usePoll(d.again);
  useEffect(() => {
    if (unseen <= 0 || marked.current === events) return;
    marked.current = events;
    api.seen(id).then(onSeen, () => { marked.current = -1; });
  }, [unseen, events]); // eslint-disable-line react-hooks/exhaustive-deps -- đánh dấu một lần cho mỗi phản hồi mới
  return d;
}

/** Một lần ghi: cùng nội dung bấm lại thì cùng khoá, nên mất trả lời cũng không ghi hai lần. */
export function useOnlineWrite(api: OnlineApi, onDone: (d: OnlineDetail & { applied: boolean }) => void) {
  const [busy, setBusy] = useState(false), [error, setError] = useState<unknown>(null), last = useRef({ body: '', key: '' }), running = useRef(false);
  const run = async (what: OnlineWrite, input: Record<string, unknown>): Promise<boolean> => {
    if (running.current) return false;
    running.current = true; setBusy(true); setError(null);
    const body = JSON.stringify([what, input]);
    if (last.current.body !== body) last.current = { body, key: newId() };
    try { const d = await api[what](input, last.current.key); last.current = { body: '', key: '' }; onDone(d); return true; } catch (e) { setError(e); return false; } finally { running.current = false; setBusy(false); }
  };
  return { busy, error, run, clear: () => setError(null) };
}

export type Priced = { got: Estimate } | { failed: unknown } | { none: true } | null;
/** Giá cửa hàng của từng đơn, hỏi lần lượt và nhớ lại; đơn đổi hàng, khách, nguồn mới hỏi lại. */
export function useEstimates(sale: SaleApi, quay: string) {
  const [sources, setSources] = useState<SaleSource[] | null>(null), [, redraw] = useState(0);
  const cache = useRef(new Map<string, Priced>()), queue = useRef<Promise<void>>(Promise.resolve()), live = useRef(true);
  useEffect(() => { live.current = true; sale.sources().then(setSources, () => setSources([])); return () => { live.current = false; }; }, [sale]);
  return useCallback((o: OnlineOrder): Priced => {
    if (!sources) return null;
    const ask = askOf(o, quay, sources as never);
    if (!ask) return { none: true };
    const key = JSON.stringify([ask, o.ship_fee]);
    if (!cache.current.has(key)) {
      cache.current.set(key, null);
      queue.current = queue.current.then(async () => {
        if (!live.current) { cache.current.delete(key); return; }
        try { cache.current.set(key, { got: estimateOf(o, await sale.quote(ask)) }); } catch (failed) { cache.current.set(key, { failed }); }
        redraw((n) => n + 1);
      });
    }
    return cache.current.get(key)!;
  }, [sources, quay, sale]);
}
