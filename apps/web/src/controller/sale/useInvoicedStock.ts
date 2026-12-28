// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 06:50 PM Johnny Chu - Chu Hoàng Anh] L4-TON-Z — CONTROLLER tồn có hoá đơn của các mặt hàng trong giỏ. Chi nhánh không bật thì hỏi một lần rồi thôi tới khi giỏ có mặt hàng mới; bật thì hỏi lại mỗi phút khi màn đang mở.
import { useEffect, useState } from 'react';
import type { KeyedCall } from '../../model/http';
import { loadInvoiced, MAX_IDS, type InvoicedStock } from '../../model/sale/invoiced-stock';

const AGAIN_MS = 60_000, NONE: ReadonlyMap<string, InvoicedStock> = new Map();
export function useInvoicedStock(call: KeyedCall, quay: string, itemIds: readonly string[]): ReadonlyMap<string, InvoicedStock> {
  const ids = [...new Set(itemIds)].sort().slice(0, MAX_IDS).join(','), key = `${quay}|${ids}`;
  const [got, setGot] = useState<{ quay: string; items: ReadonlyMap<string, InvoicedStock> } | null>(null);
  useEffect(() => {
    if (!quay || !ids) return;
    let off = false, timer: ReturnType<typeof setTimeout> | undefined;
    const ask = async () => {
      let on = true;
      if (!document.hidden) try { const r = await loadInvoiced(call, quay, ids); on = r.enabled; if (!off) setGot({ quay, items: new Map(r.items.map((x) => [x.item_id, x])) }); } catch { if (!off) setGot(null); } // nuot-loi: không hỏi được thì hiện tồn như thường, máy chủ vẫn kiểm lúc bán
      if (!off && on) timer = setTimeout(() => void ask(), AGAIN_MS);
    };
    void ask();
    return () => { off = true; clearTimeout(timer); };
  }, [call, key]);
  return got?.quay === quay ? got.items : NONE;
}
