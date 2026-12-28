// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 11:55 AM Johnny Chu - Chu Hoàng Anh] L1-BILL — CONTROLLER người đứng quầy + quầy đang chọn, dùng chung cho màn bán và màn đơn hàng (tách từ useSale).
import { useEffect, useState } from 'react';
import type { Counter, Identity, SaleApi } from '../../model/sale/api';
import { useTabReturn } from '../shell/usePageTabs';

/** Quầy chọn lần trước là tuỳ chọn hiển thị (không phải dữ liệu giao dịch) ⇒ localStorage theo người. */
const lastKey = (i: Identity) => `open-kiot:quay:${i.tenantId}:${i.userId}`;
export const readLast = (i: Identity) => { try { return localStorage.getItem(lastKey(i)); } catch { return null; } };
const writeLast = (i: Identity, q: string) => { try { localStorage.setItem(lastKey(i), q); } catch { /* nuot-loi: không nhớ được quầy ⇒ lần sau chọn lại */ } };

/** Báo cho phần ngoài màn (số trên tab ghim) biết máy vừa đổi quầy. */
export const COUNTER_EVENT = 'open-kiot:doi-quay';

export function useCounter(api: SaleApi, known?: Identity) {
  const [who, setWho] = useState<Identity | null>(null);
  const [counters, setCounters] = useState<Counter[] | null>(null);
  const [quay, setQuay] = useState<string | null>(null);
  const [bootError, setBootError] = useState<unknown>(null);
  const [turn, setTurn] = useState(0);
  useEffect(() => {
    let off = false;
    setBootError(null);
    Promise.all([known ?? api.me(), api.counters()]).then(([i, list]) => {
      if (off) return;
      const last = readLast(i);
      setWho(i);
      setCounters(list);
      setQuay(list.find((c) => c.code === last)?.code ?? (list.length === 1 ? list[0]!.code : null));
    }, (e: unknown) => { if (!off) setBootError(e); });
    return () => { off = true; };
  }, [api, known, turn]);
  // màn khác vừa đổi quầy: tab mở lại theo quầy đó
  useTabReturn(() => { const last = who && readLast(who); if (last && counters?.some((c) => c.code === last)) setQuay(last); });
  return {
    who, counters, quay, bootError,
    /** Đơn vị và người đang đăng nhập: chỗ giữ ý định gửi dở. */
    scope: `${who?.tenantId}:${who?.userId}`,
    counterName: counters?.find((c) => c.code === quay)?.name,
    reload: () => setTurn((n) => n + 1),
    chooseCounter: (code: string) => { if (who) writeLast(who, code); setQuay(code); dispatchEvent(new Event(COUNTER_EVENT)); },
  };
}
export type CounterState = ReturnType<typeof useCounter>;
