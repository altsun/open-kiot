// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 06:17 PM Johnny Chu - Chu Hoàng Anh] L2-KHO-QUA-BAN — CONTROLLER tồn kho quà của quầy và một lần chuyển hàng sang kho quà.
import { useMemo, useRef, useState } from 'react';
import { newId, type KeyedCall } from '../../model/http';
import { giftStockApi, type GiftStock } from '../../model/sale/gift-stock';
import { useFresh } from '../useFresh';

/** `ids` null = chưa cần hỏi. Tồn chỉ để thu ngân biết, đọc không được thì màn bán vẫn bán; máy chủ kiểm lại khi nhận đơn. */
export function useGiftStock(call: KeyedCall, quay: string, ids: readonly string[] | null): { data: GiftStock | null; again: () => void } {
  const api = useMemo(() => giftStockApi(call), [call]);
  return useFresh(ids && JSON.stringify([quay, ids]), () => api.get(quay, ids!));
}
/** Bấm lại cùng nội dung thì cùng khoá: mất trả lời cũng không chuyển hai lần. */
export function useGiftTransfer(call: KeyedCall, quay: string, onDone: (no: string, qty: string) => void) {
  const api = useMemo(() => giftStockApi(call), [call]), [busy, setBusy] = useState(false), [error, setError] = useState<unknown>(null), last = useRef({ body: '', key: '' }), running = useRef(false);
  const run = async (item_id: string, qty: string, note: string) => {
    if (running.current) return;
    running.current = true; setBusy(true); setError(null);
    const body = JSON.stringify([item_id, qty, note]);
    if (last.current.body !== body) last.current = { body, key: newId() };
    try { onDone((await api.transfer({ quay, item_id, qty, note }, last.current.key)).transfer_no, qty); } catch (e) { setError(e); } finally { running.current = false; setBusy(false); }
  };
  return { busy, error, run };
}
