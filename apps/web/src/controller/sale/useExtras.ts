// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 04:01 PM Johnny Chu - Chu Hoàng Anh] L1-BAN2 — CONTROLLER ghi chú tổng và nguồn bán của hoá đơn đang mở.
import { useCallback, useEffect, useRef, useState } from 'react';
import type { SaleApi } from '../../model/sale/api';
import type { ServerError } from '../../model/sale/attempt';
import type { CartTab } from '../../model/sale/cart';
import { setNote, setSource, sourceOf, type SaleSource } from '../../model/sale/extras';
import { setShip, shipOf } from '../../model/sale/ship';
import type { CartHandle } from './useCart';

export function useExtras(api: SaleApi, cart: CartHandle, tab: CartTab, ships: boolean) {
  const [sources, setSources] = useState<SaleSource[]>([]);
  const [turn, setTurn] = useState(0);
  /** Nguồn vừa ngừng dùng của một hoá đơn: phải báo, vì đổi nguồn có thể đổi giá theo chương trình. */
  const [gone, setGone] = useState<{ tabId: string; name: string } | null>(null);
  const [noteOpen, setNoteOpen] = useState(false);
  useEffect(() => {
    let off = false;
    api.sources().then((x) => { if (!off) setSources(x); }, () => undefined); // chưa đọc được ⇒ không hiện ô, máy chủ ghi nguồn mặc định
    return () => { off = true; };
  }, [api, turn]);
  const list = useRef(sources);
  list.current = sources;
  const at = useRef(tab.id);
  at.current = tab.id;
  const { apply } = cart;
  return {
    sources, source: sourceOf(sources, tab.source), noteOpen, setNoteOpen,
    sourceFor: useCallback((t: CartTab) => sourceOf(list.current, t.source), []),
    sourceGone: gone?.tabId === tab.id ? gone.name : null,
    /** Máy chủ báo nguồn không dùng được nữa ⇒ nhớ tên để báo, lấy danh sách mới. */
    reloadSources: useCallback((error: unknown) => {
      const code = ((error ?? {}) as ServerError).details?.source, x = list.current.find((y) => y.code === code);
      if (x) setGone({ tabId: at.current, name: x.name });
      setTurn((n) => n + 1);
    }, []),
    chooseSource: (code: string) => { setGone(null); apply((s, e) => setSource(s, tab.id, code, e)); },
    /** Cửa hàng bật thu hộ thì hiện ô tiền ship; hoá đơn đổi hàng không thu ship. */
    shipShown: ships && !tab.exchange, ship: shipOf(tab, ships),
    shipFor: useCallback((t: CartTab) => shipOf(t, ships), [ships]),
    writeShip: (amount: string) => { apply((s, e) => setShip(s, tab.id, amount, e)); },
    writeNote: (text: string) => { apply((s, e) => setNote(s, tab.id, text, e)); },
  };
}
