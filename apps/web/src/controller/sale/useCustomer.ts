// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 12:13 PM Johnny Chu - Chu Hoàng Anh] L1-KHACH — CONTROLLER ô khách hàng: tìm trong danh mục, chọn, dùng khách mới theo SĐT, bỏ chọn. ADAPT open-pos@104b3075:react/src/features/sale/legacy/LegacyCustomerSearch.tsx.
import { useEffect, useRef, useState } from 'react';
import type { SaleApi } from '../../model/sale/api';
import { activeTab, isLocked, tabById } from '../../model/sale/cart';
import { fullPhone, setCustomer, type CartCustomer, type FoundPartner } from '../../model/sale/customer';
import type { CartHandle } from './useCart';

export function useCustomer(api: SaleApi, cart: CartHandle, lost: (name: string, no: number) => void) {
  const tab = activeTab(cart.state);
  const [q, setQText] = useState('');
  const [open, setOpen] = useState(false);
  const [found, setFound] = useState<{ q: string; items: FoundPartner[] } | null>(null);
  const [cursor, setCursor] = useState(0);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const ref = useRef<HTMLInputElement>(null);
  const text = q.trim();
  const items = open && found?.q === text ? found.items : null;
  const phone = fullPhone(q);

  const reset = () => { setQText(''); setOpen(false); setCreating(false); setFound(null); setCursor(0); setError(null); };
  useEffect(reset, [tab.id]);
  useEffect(() => {
    if (text.length < 2) return;
    let off = false;
    const timer = setTimeout(() => {
      api.customers(text).then((r) => { if (!off) { setFound({ q: text, items: r }); setCursor(0); setError(null); } }, (e: unknown) => { if (!off) setError(e); });
    }, 200);
    return () => { off = true; clearTimeout(timer); };
  }, [api, text]);

  const put = (c: CartCustomer | undefined) => { cart.apply((s) => setCustomer(s, c)); reset(); };
  /** Danh sách không trả SĐT nên đọc lại khách vừa chọn, rồi gắn vào đúng hoá đơn lúc chọn; hoá đơn đó hết nhận được thì báo. */
  const choose = async (p: FoundPartner) => {
    const to = { id: tab.id, no: tab.no };
    const here = () => activeTab(cart.current()).id === to.id;
    try {
      const c = await api.customer(p.id);
      const at = tabById(cart.current(), to.id);
      const who = { code: c.code, name: c.name, phone: c.phone || (fullPhone(c.code) ?? '') };
      if (!at || isLocked(at) || !cart.apply((s) => setCustomer(s, who, to.id))) lost(c.name, to.no);
      else if (here()) reset();
    } catch (e) { if (here()) setError(e); else lost(p.name, to.no); }
  };
  return {
    q, items, cursor, creating, error, phone, ref,
    /** Gõ đủ SĐT mà danh mục chưa có ⇒ dùng khách mới, tạo cùng lúc chốt đơn. */
    canCreate: items !== null && items.length === 0,
    setQ: (v: string) => { setQText(v); setOpen(true); setCreating(false); setError(null); },
    move: (d: 1 | -1) => setCursor((c) => (items?.length ? (c + d + items.length) % items.length : 0)),
    setCursor, choose, reset,
    enter: () => {
      const hit = items?.find((x) => x.code === phone) ?? items?.[cursor];
      if (hit) void choose(hit); else if (phone && items?.length === 0) setCreating(true);
    },
    startCreate: () => setCreating(true),
    create: (name: string) => { if (phone && name.trim()) put({ name: name.trim(), phone }); },
    clear: () => put(undefined),
    close: () => setOpen(false),
  };
}
export type CustomerBox = ReturnType<typeof useCustomer>;
