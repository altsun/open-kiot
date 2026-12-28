// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 05:55 PM Johnny Chu - Chu Hoàng Anh] L1-DUYET-NHOM — CONTROLLER hộp duyệt nhóm hàng: cây nhóm hỏi một lần khi mở, danh sách hỏi lại mỗi khi đổi nhóm, bộ lọc, mốc, trang; trả lời của lần hỏi cũ thì bỏ.
import { useEffect, useMemo, useState } from 'react';
import type { KeyedCall } from '../../model/http';
import { browseApi, FIRST, turn, type BrowseAsk, type BrowsePage, type GroupNode } from '../../model/sale/browse';

export function useBrowse(call: KeyedCall, quay: string) {
  const api = useMemo(() => browseApi(call), [call]);
  const [groups, setGroups] = useState<GroupNode[] | null>(null);
  const [ask, setAsk] = useState<BrowseAsk>(FIRST);
  const [found, setFound] = useState<{ ask: BrowseAsk; page: BrowsePage } | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [again, setAgain] = useState(0);
  useEffect(() => {
    let off = false;
    api.groups(quay).then((g) => { if (!off) setGroups(g); }, (e: unknown) => { if (!off) setError(e); });
    return () => { off = true; };
  }, [api, quay, again]);
  useEffect(() => {
    let off = false;
    setError(null);
    api.list(quay, ask).then((page) => { if (!off) setFound({ ask, page }); }, (e: unknown) => { if (!off) setError(e); });
    return () => { off = true; };
  }, [api, quay, ask, again]);
  return {
    groups: groups ?? [], ask, error, page: found?.ask === ask ? found.page : null,
    go: (to: Partial<BrowseAsk>) => setAsk((a) => turn(a, to)), retry: () => setAgain((n) => n + 1),
  };
}
