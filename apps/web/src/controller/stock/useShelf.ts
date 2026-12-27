// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 05:17 PM Johnny Chu - Chu Hoàng Anh] L4-MAN-KE — CONTROLLER trình sửa kệ kiểm kho: bản đang sửa, dấu chưa lưu, chặn rời trang khi chưa lưu, nhập tệp, lấy mẫu chi nhánh khác, lưu.
import { useEffect, useMemo, useRef, useState } from 'react';
import { newId } from '../../model/http';
import { shelf, stockOfShop, unplaced, type EditShelf } from '../../model/stock/shelf';
import { shelfApi } from '../../model/stock/shelf-api';
import { useFresh } from '../useFresh';
import type { StockView } from './useStock';

export function useShelf(v: StockView) {
  const api = useMemo(() => shelfApi(v.call), [v.call]);
  const r = useFresh(`ke:${v.branch}`, async () => {
    const [report, layout, sources] = await Promise.all([v.api.report(v.branch), api.get(v.branch), api.sources(v.branch)]);
    return { stock: stockOfShop(report.rows), layout, sources };
  });
  /** null = chưa sửa gì, đang xem đúng bản đã lưu. */
  const [draft, setDraft] = useState<EditShelf[] | null>(null);
  const [saving, setSaving] = useState(false);
  const shut = useRef<boolean[]>([]); // lưu xong các kệ đang thu gọn vẫn thu gọn
  const saved = useMemo(() => (r.data?.layout.shelves ?? []).map((s, i) => shelf(s.name, [...s.skus], shut.current[i])), [r.data]);
  /** Thu gọn / mở kệ không phải là thay đổi cần lưu. */
  const [closed, setClosed] = useState<ReadonlyMap<string, boolean>>(new Map());
  const shelves = (draft ?? saved).map((s) => ({ ...s, closed: closed.get(s.id) ?? s.closed }));
  const dirty = draft !== null;
  useEffect(() => {
    if (!dirty) return;
    const stop = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ''; };
    addEventListener('beforeunload', stop);
    return () => removeEventListener('beforeunload', stop);
  }, [dirty]);
  return {
    api, load: r, shelves, dirty, saving, stock: r.data?.stock, sources: r.data?.sources ?? [], savedAt: r.data?.layout.updated_at ?? null,
    un: r.data ? unplaced(r.data.stock.order, shelves) : [],
    edit: (next: EditShelf[]) => setDraft(next),
    toggle: (s: EditShelf) => setClosed(new Map(closed).set(s.id, !s.closed)),
    drop: () => setDraft(null),
    async save(list: readonly EditShelf[]) {
      setSaving(true);
      // lưu là thay cả danh sách nên gửi lại sau lỗi mạng không sinh thêm gì
      try { await api.save(v.branch, list, newId()); shut.current = list.map((s) => s.closed); await r.run(); setDraft(null); } finally { setSaving(false); }
    },
  };
}
export type ShelfView = ReturnType<typeof useShelf>;

/** Đang có thay đổi chưa lưu mà bấm sang màn khác trong ứng dụng thì giữ lại để hỏi. */
export function useLeaveGuard(on: boolean, ask: (go: () => void) => void) {
  useEffect(() => {
    if (!on) return;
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
