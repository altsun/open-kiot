// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 04:01 PM Johnny Chu - Chu Hoàng Anh] L1-BAN2 — CONTROLLER ghi chú tổng và nguồn bán của hoá đơn đang mở.
import { useCallback, useEffect, useRef, useState } from 'react';
import type { SaleApi } from '../../model/sale/api';
import type { CartTab } from '../../model/sale/cart';
import { setNote, setSource, sourceOf, type SaleSource } from '../../model/sale/extras';
import type { CartHandle } from './useCart';

export function useExtras(api: SaleApi, cart: CartHandle, tab: CartTab) {
  const [sources, setSources] = useState<SaleSource[]>([]);
  const [turn, setTurn] = useState(0);
  const [noteOpen, setNoteOpen] = useState(false);
  useEffect(() => {
    let off = false;
    api.sources().then((x) => { if (!off) setSources(x); }, () => undefined); // chưa đọc được ⇒ không hiện ô, máy chủ ghi nguồn mặc định
    return () => { off = true; };
  }, [api, turn]);
  const list = useRef(sources);
  list.current = sources;
  const { apply } = cart;
  return {
    sources, source: sourceOf(sources, tab.source), noteOpen, setNoteOpen,
    sourceFor: useCallback((t: CartTab) => sourceOf(list.current, t.source), []),
    reloadSources: useCallback(() => setTurn((n) => n + 1), []),
    chooseSource: (code: string) => { apply((s, e) => setSource(s, tab.id, code, e)); },
    writeNote: (text: string) => { apply((s, e) => setNote(s, tab.id, text, e)); },
  };
}
