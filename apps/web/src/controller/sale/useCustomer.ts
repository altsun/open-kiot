// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 12:13 PM Johnny Chu - Chu Hoàng Anh] L1-KHACH — CONTROLLER ô khách hàng: tìm trong danh mục, chọn, dùng khách mới theo SĐT, bỏ chọn. ADAPT open-pos@104b3075:react/src/features/sale/legacy/LegacyCustomerSearch.tsx.
import { useEffect, useRef, useState } from 'react';
import type { Customer, CustomersApi } from '../../model/customers/api';
import { activeTab, isLocked, tabById } from '../../model/sale/cart';
import { cartCustomerOf, fullPhone, setCustomer, type CartCustomer } from '../../model/sale/customer';
import type { CartHandle } from './useCart';

export function useCustomer(api: CustomersApi, cart: CartHandle, lost: (name: string, no: number) => void) {
  const tab = activeTab(cart.state);
  const [q, setQText] = useState('');
  const [open, setOpen] = useState(false);
  const [found, setFound] = useState<{ q: string; items: Customer[] } | null>(null);
  const [cursor, setCursor] = useState(0);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [checking, setChecking] = useState(false);
  /** SĐT khách mới trùng khách cũ: đã dùng khách cũ. */
  const [existed, setExisted] = useState<Customer | null>(null);
  const ref = useRef<HTMLInputElement>(null);
  const text = q.trim();
  const items = open && found?.q === text ? found.items : null;
  const phone = fullPhone(q);

  const reset = () => { setQText(''); setOpen(false); setCreating(false); setFound(null); setCursor(0); setError(null); };
  useEffect(() => { reset(); setExisted(null); }, [tab.id]);
  useEffect(() => {
    if (text.length < 2) return;
    let off = false;
    const timer = setTimeout(() => {
      api.search(text).then((r) => { if (!off) { setFound({ q: text, items: r }); setCursor(0); setError(null); } }, (e: unknown) => { if (!off) setError(e); });
    }, 200);
    return () => { off = true; clearTimeout(timer); };
  }, [api, text]);

  const put = (c: CartCustomer | undefined) => { cart.apply((s) => setCustomer(s, c)); reset(); };
  const choose = (c: Customer) => put(cartCustomerOf(c));
  /** Khách mới: hỏi máy chủ trước, trùng SĐT thì dùng khách cũ. Trả lời về thì gắn vào đúng hoá đơn lúc bấm; hoá đơn đó hết nhận được thì báo. */
  const create = async (raw: string) => {
    const name = raw.trim();
    if (!phone || !name || checking) return;
    const to = { id: tab.id, no: tab.no };
    const here = () => activeTab(cart.current()).id === to.id;
    setChecking(true);
    setError(null);
    try {
      const r = await api.check(phone, name);
      const at = tabById(cart.current(), to.id);
      if (!at || isLocked(at) || !cart.apply((s) => setCustomer(s, cartCustomerOf({ ...r.customer, isNew: r.status === 'new' }), to.id))) lost(r.customer.name, to.no);
      else if (here()) { reset(); if (r.status === 'exists') setExisted(r.customer); }
    } catch (e) { if (here()) setError(e); else lost(name, to.no); } finally { setChecking(false); }
  };
  return {
    q, items, cursor, creating, checking, existed, error, phone, ref,
    /** Gõ đủ SĐT mà danh mục chưa có ⇒ dùng khách mới, tạo cùng lúc chốt đơn. */
    canCreate: items !== null && items.length === 0,
    setQ: (v: string) => { setQText(v); setOpen(true); setCreating(false); setError(null); setExisted(null); },
    move: (d: 1 | -1) => setCursor((c) => (items?.length ? (c + d + items.length) % items.length : 0)),
    setCursor, choose, create, reset,
    enter: () => {
      const hit = items?.find((x) => x.phone === phone || x.code === phone) ?? items?.[cursor];
      if (hit) choose(hit); else if (phone && items?.length === 0) setCreating(true);
    },
    startCreate: () => setCreating(true),
    clear: () => { setExisted(null); put(undefined); },
    close: () => setOpen(false),
  };
}
export type CustomerBox = ReturnType<typeof useCustomer>;
