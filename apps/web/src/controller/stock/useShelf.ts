// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 05:17 PM Johnny Chu - Chu Hoàng Anh] L4-MAN-KE — CONTROLLER trình sửa kệ kiểm kho: bản đang sửa, dấu chưa lưu, chặn rời trang khi chưa lưu, nhập tệp, lấy mẫu chi nhánh khác, lưu.
import { useEffect, useMemo, useRef, useState } from 'react';
import { shelf, stockOfShop, unplaced, type EditShelf, type Shelf } from '../../model/stock/shelf';
import { shelfApi, type Layout } from '../../model/stock/shelf-api';
import { useFresh } from '../useFresh';
import { useSend } from '../useSend';
import { useTabDirty, useTabShown } from '../shell/usePageTabs';
import type { StockView } from './useStock';

const plain = (l: readonly Shelf[]): Shelf[] => l.map(({ name, skus }) => ({ name, skus }));
/** `onSaved(rỗng)`: vừa lưu một danh sách, hay vừa xoá cấu hình. */
export function useShelf(v: StockView, onSaved: (cleared: boolean) => void) {
  const api = useMemo(() => shelfApi(v.call), [v.call]);
  const r = useFresh(`ke:${v.branch}`, async () => {
    const [report, layout, sources] = await Promise.all([v.api.report(v.branch), api.get(v.branch), api.sources(v.branch)]);
    return { stock: stockOfShop(report.rows), layout, sources };
  });
  /** null = chưa sửa gì, đang xem đúng bản đã lưu. */
  const [draft, setDraft] = useState<EditShelf[] | null>(null);
  /** Bản vừa lưu, do máy chủ trả về. */
  const [now, setNow] = useState<Layout | null>(null);
  useEffect(() => setNow(null), [v.branch]);
  const layout = now ?? r.data?.layout, got = useRef<Layout | null>(null);
  const shut = useRef<boolean[]>([]); // lưu xong các kệ đang thu gọn vẫn thu gọn
  const saved = useMemo(() => (layout?.shelves ?? []).map((s, i) => shelf(s.name, [...s.skus], shut.current[i])), [layout]);
  /** Thu gọn / mở kệ không phải là thay đổi cần lưu. */
  const [closed, setClosed] = useState<ReadonlyMap<string, boolean>>(new Map());
  const shelves = (draft ?? saved).map((s) => ({ ...s, closed: closed.get(s.id) ?? s.closed }));
  const s = useSend<{ shelves: Shelf[] }>(`${v.scope}:ke:${v.branch ?? ''}`, (b, key) => api.save(v.branch, b.shelves, key).then((x) => { got.current = x; }), () => { setNow(got.current); setDraft(null); onSaved(got.current?.shelves.length === 0);
    // gửi lại nhận về bản đã lưu lúc trước; người khác có thể đã lưu bản mới hơn: đọc lại
    r.run().then(() => setNow(null)).catch(() => { /* nuot-loi: đang hiện bản vừa lưu, lỗi đọc lại nằm ở r.error */ });
  }), { held } = s;
  // lần lưu chưa rõ kết quả: hiện đúng danh sách đã gửi, khoá sửa cho tới khi gửi lại xong
  useEffect(() => { if (held) setDraft((d) => (d && JSON.stringify(plain(d)) === JSON.stringify(held.body.shelves) ? d : held.body.shelves.map((x) => shelf(x.name, [...x.skus])))); }, [held]);
  const dirty = draft !== null && held === null;
  useTabDirty(draft !== null || held !== null); // bản nháp hoặc lần lưu chưa rõ kết quả: đóng tab thì hỏi lại
  useEffect(() => {
    if (!dirty) return;
    const stop = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ''; };
    addEventListener('beforeunload', stop);
    return () => removeEventListener('beforeunload', stop);
  }, [dirty]);
  return {
    api, load: r, shelves, dirty, held: held !== null, send: s, saving: s.busy, stock: r.data?.stock, sources: r.data?.sources ?? [], savedAt: layout?.updated_at ?? null,
    un: r.data ? unplaced(r.data.stock.order, shelves) : [],
    edit: (next: EditShelf[]) => { if (!held) setDraft(next); },
    toggle: (s: EditShelf) => setClosed(new Map(closed).set(s.id, !s.closed)),
    drop: () => setDraft(null),
    save(list: readonly EditShelf[]) { shut.current = list.map((x) => x.closed); void s.submit(held?.body ?? { shelves: plain(list) }); },
  };
}
export type ShelfView = ReturnType<typeof useShelf>;

/** Đang có thay đổi chưa lưu mà bấm sang màn khác trong ứng dụng thì giữ lại để hỏi. */
export function useLeaveGuard(on: boolean, ask: (go: () => void) => void) {
  const shown = useTabShown(); // tab ẩn không chặn bấm ở trang khác
  useEffect(() => {
    if (!on || !shown) return;
    const stop = (e: MouseEvent) => {
      const a = (e.target as Element | null)?.closest?.('a[href^="#"]');
      if (!a) return;
      e.preventDefault(); e.stopPropagation();
      ask(() => { location.hash = a.getAttribute('href')!; });
    };
    document.addEventListener('click', stop, true);
    return () => document.removeEventListener('click', stop, true);
  });
}
