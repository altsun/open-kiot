// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-31 10:30 PM Johnny Chu - Chu Hoàng Anh] P-OFF-DUYET-MAN — CONTROLLER màn duyệt đơn bán lúc mất mạng: đọc danh sách theo địa chỉ, sang trang bằng con trỏ của máy chủ, và một lần bấm duyệt. Duyệt không cần khoá chống trùng vì máy chủ chỉ ghi lần đầu.
import { useEffect, useMemo, useRef, useState } from 'react';
import type { KeyedCall } from '../../model/http';
import { filterHash, reviewApi, type Filter, type OfflineSale, type ReviewApi, type ReviewPage } from '../../model/offline-review/api';
import { saleApi, type Identity } from '../../model/sale/api';
import { useCounter } from '../sale/useCounter';
import { useLoaded } from '../useLoaded';
import { pendingCount } from './pending';

export function useReviewPage(call: KeyedCall, known?: Identity) {
  return { ...useCounter(useMemo(() => saleApi(call), [call]), known), api: useMemo(() => reviewApi(call), [call]) };
}

/** Con trỏ của từng trang đã đi qua; đổi bộ lọc thì về trang đầu. */
export function useReviewList(api: ReviewApi, f: Filter) {
  const at = filterHash(f), [turn, setTurn] = useState(0), [walk, setWalk] = useState<{ at: string; cursors: (string | null)[] }>({ at, cursors: [null] });
  const cursors = walk.at === at ? walk.cursors : [null], cursor = cursors[cursors.length - 1] ?? null;
  const { got, busy } = useLoaded<ReviewPage>(JSON.stringify([at, cursor, turn]), async () => { const p = await api.list(f, cursor); pendingCount.put(p.pending); return p; });
  /** Số đang chờ của lần đọc gần nhất: không nháy về trống mỗi khi đổi bộ lọc. */
  const [pending, setPending] = useState<number | null>(null);
  useEffect(() => { if (got && 'data' in got) setPending(got.data.pending); }, [got]);
  const next = got && 'data' in got ? got.data.next_cursor : null;
  return {
    got, busy, pending, page: cursors.length, hasNext: next !== null,
    next: () => { if (next) setWalk({ at, cursors: [...cursors, next] }); },
    back: () => setWalk({ at, cursors: cursors.length > 1 ? cursors.slice(0, -1) : [null] }),
    reload: () => setTurn((n) => n + 1),
  };
}

export function useApprove(api: ReviewApi, x: OfflineSale, onDone: (got: OfflineSale) => void) {
  const [busy, setBusy] = useState(false), [error, setError] = useState<unknown>(null), running = useRef(false);
  return {
    busy, error,
    async submit(note: string) {
      if (running.current) return; // bấm hai lần: chỉ một lần gửi
      running.current = true; setBusy(true); setError(null);
      try { onDone(await api.approve(x.sale_id, note)); } catch (e) { setError(e); } finally { running.current = false; setBusy(false); }
    },
  };
}
