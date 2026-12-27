// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 11:08 AM Johnny Chu - Chu Hoàng Anh] P3-2 — CONTROLLER giỏ: trạng thái đọc ngay được (ref, để hai lần bấm liền nhau thấy cùng một giỏ), ghi IndexedDB tuần tự, mỗi quầy + người chỉ một cửa sổ giữ giỏ.
import { useCallback, useEffect, useRef, useState } from 'react';
import { openLocalStore, type LocalStore } from '../../core-candidate/local-store';
import { newId } from '../../model/http';
import { emptyCart, reviveCart, type CartState, type Env } from '../../model/sale/cart';

const env = (): Env => ({ now: Date.now(), id: newId });
let store: LocalStore | null = null;
const cartStore = () => (store ??= openLocalStore('open-kiot-ban', 'gio'));

/** Đọc giỏ đã lưu mà không giành quyền giữ giỏ (màn ca đếm hoá đơn còn giữ). */
export const peekCart = async (scope: string): Promise<CartState> => reviveCart(await cartStore().get(scope), env());

export interface CartHandle {
  /** loading: đang đọc; waiting: cửa sổ khác đang giữ giỏ này. */
  phase: 'loading' | 'waiting' | 'ready';
  state: CartState;
  saved: boolean;
  current: () => CartState;
  /** false = giỏ không còn thuộc màn này (đang đổi quầy, đã đăng xuất): không có gì được ghi. */
  apply: (f: (s: CartState, e: Env) => CartState) => boolean;
  /** Xong khi mọi thay đổi trước đó đã nằm trên đĩa (hoặc trình duyệt không cho lưu ⇒ `saved` = false). */
  flush: () => Promise<void>;
}

export function useCart(scope: string | null): CartHandle {
  const ref = useRef<CartState>(emptyCart(env()));
  const queue = useRef<Promise<void>>(Promise.resolve());
  const owner = useRef<string | null>(null);
  const [state, setState] = useState(ref.current);
  const [phase, setPhase] = useState<CartHandle['phase']>('loading');
  const [saved, setSaved] = useState(true);

  useEffect(() => {
    if (!scope) return;
    let off = false;
    let release = () => {};
    const stop = new AbortController();
    const own = async () => {
      const raw = await cartStore().get(scope).catch(() => { setSaved(false); return null; });
      if (off) return;
      owner.current = scope;
      ref.current = reviveCart(raw, env());
      setState(ref.current);
      setPhase('ready');
      await new Promise<void>((r) => { release = r; });
    };
    setPhase('loading');
    if (navigator.locks) {
      const slow = setTimeout(() => setPhase((p) => (p === 'loading' ? 'waiting' : p)), 400);
      void navigator.locks.request(`open-kiot-ban:${scope}`, { signal: stop.signal }, () => { clearTimeout(slow); return own(); }).catch(() => undefined);
    } else void own();
    return () => { off = true; owner.current = null; stop.abort(); release(); };
  }, [scope]);

  const apply = useCallback<CartHandle['apply']>((f) => {
    const key = owner.current;
    if (!key) return false; // đã rời màn: ý định còn trên đĩa, lần mở sau gửi lại cùng khoá
    const next = f(ref.current, env());
    if (next === ref.current) return true;
    ref.current = next;
    setState(next);
    queue.current = queue.current.then(() => cartStore().set(key, next)).then(() => setSaved(true), () => setSaved(false));
    return true;
  }, []);

  return { phase, state, saved, current: useCallback(() => ref.current, []), apply, flush: useCallback(() => queue.current, []) };
}
