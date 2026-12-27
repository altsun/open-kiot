// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 11:16 AM Johnny Chu - Chu Hoàng Anh] P3-2 — CONTROLLER màn bán: ghép danh tính, quầy, ca, giỏ, tìm hàng, báo giá, trả tiền, phím tắt. View chỉ nhận kết quả của hook này.
//   Luồng theo open-pos@104b3075:react/src/features/sale/SaleScreen.tsx (openPayment, requirePayMethod, F2 / F7 / F8 / F9).
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { KeyedCall } from '../../model/http';
import { saleApi, type Counter, type Identity, type Shift } from '../../model/sale/api';
import { activeTab, addItem, cartScope, choosePay, isLocked, type FoundItem } from '../../model/sale/cart';
import { commandOf } from '../../model/sale/shortcut';
import type { PayChoice } from '../../model/sale/split';
import { addBlock, type AddBlock } from '../../model/sale/stock-guard';
import { useCart } from './useCart';
import { useCheckout } from './useCheckout';
import { useQuote } from './useQuote';
import { useSearch } from './useSearch';

/** Vì sao nút Thanh toán đang tắt. */
export type PayBlocked = 'pending' | 'empty' | 'no_quote' | 'zero' | null;

/** Quầy chọn lần trước là tuỳ chọn hiển thị (không phải dữ liệu giao dịch) ⇒ localStorage theo người. */
const lastKey = (i: Identity) => `open-kiot:quay:${i.tenantId}:${i.userId}`;
const readLast = (i: Identity) => { try { return localStorage.getItem(lastKey(i)); } catch { return null; } };
const writeLast = (i: Identity, q: string) => { try { localStorage.setItem(lastKey(i), q); } catch { /* nuot-loi: không nhớ được quầy ⇒ lần sau chọn lại */ } };

export function useSale(call: KeyedCall, known?: Identity) {
  const api = useMemo(() => saleApi(call), [call]);
  const [who, setWho] = useState<Identity | null>(null);
  const [counters, setCounters] = useState<Counter[] | null>(null);
  const [quay, setQuay] = useState<string | null>(null);
  const [bootError, setBootError] = useState<unknown>(null);
  const [turn, setTurn] = useState(0);
  const [shift, setShift] = useState<Shift | undefined>(undefined);
  const [dialog, setDialog] = useState<PayChoice | null>(null);
  const [payNext, setPayNext] = useState<PayChoice | null>(null);
  const [payMissing, setPayMissing] = useState(0);
  const [notAdded, setNotAdded] = useState<AddBlock | { code: 'locked' } | null>(null);
  const enforceStock = useRef(true); // chưa đọc được chính sách ⇒ chặn như OpenPOS
  const searchRef = useRef<HTMLInputElement>(null);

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
    api.blocksStock().then((v) => { enforceStock.current = v; }, () => undefined);
    return () => { off = true; };
  }, [api, known, turn]);
  useEffect(() => {
    if (!quay) return;
    let off = false;
    setShift(undefined);
    api.shift(quay).then((v) => { if (!off) setShift(v); }, () => undefined);
    return () => { off = true; };
  }, [api, quay]);

  const cart = useCart(who && quay ? cartScope({ ...who, quay }) : null);
  const tab = activeTab(cart.state);
  const { quote, requote } = useQuote(api, cart.phase === 'ready' ? quay : null, tab);
  const checkout = useCheckout(api, quay, cart, requote);
  const { apply, current } = cart;
  const { clearFailure } = checkout;
  const onPick = useCallback((it: FoundItem) => {
    const s = current();
    const no = isLocked(activeTab(s)) ? { code: 'locked' as const } : addBlock(s, it, enforceStock.current);
    setNotAdded(no);
    if (!no) { clearFailure(); apply((c, e) => addItem(c, it, e)); }
  }, [apply, current, clearFailure]);
  const search = useSearch(api, quay, onPick);
  useEffect(() => { setNotAdded(null); setPayMissing(0); }, [tab.id]);

  const payBlocked: PayBlocked = isLocked(tab) ? 'pending' : quote.status === 'empty' ? 'empty' : quote.status === 'error' ? 'no_quote'
    : quote.status === 'ok' && Number(quote.quote.totals.total) === 0 ? 'zero' : null;
  const choose = useCallback((c: PayChoice) => { setPayMissing(0); apply((s) => choosePay(s, c)); }, [apply]);
  /** F7 / F8 / F9: chọn thẳng hình thức rồi mở hộp thanh toán. Quét xong bấm liền tay thì chờ mã vừa quét vào giỏ đã. */
  const payWith = (c: PayChoice) => {
    choose(c);
    if (search.waiting > 0) setPayNext(c);
    else if (!payBlocked && !checkout.receipt) { setNotAdded(null); setDialog(c); }
  };
  useEffect(() => {
    if (!payNext || search.waiting > 0) return;
    setPayNext(null);
    if (!payBlocked && !notAdded && !search.note) setDialog(payNext); // có mã không vào giỏ ⇒ để thu ngân xem câu báo trước
  }, [payNext, search.waiting, search.note, payBlocked, notAdded]);
  /** Nút Thanh toán: chưa chọn hình thức ⇒ ô nháy đỏ và nhận con trỏ (SaleToolbar vẽ lại ô theo payMissing). */
  const pay = () => {
    if (tab.payMethod) return payWith(tab.payMethod);
    setPayMissing((n) => n + 1);
  };
  const focusSearch = useCallback(() => searchRef.current?.focus(), []);

  const onKey = useRef<(e: KeyboardEvent) => void>(() => {});
  onKey.current = (e) => {
    const c = commandOf(e);
    if (!c || cart.phase !== 'ready') return;
    e.preventDefault();
    if (checkout.receipt) return;
    if (c.do === 'pay') payWith(c.choice);
    else if (!dialog) focusSearch();
  };
  useEffect(() => {
    const on = (e: KeyboardEvent) => onKey.current(e);
    addEventListener('keydown', on);
    return () => removeEventListener('keydown', on);
  }, []);
  useEffect(() => { if (cart.phase === 'ready' && !dialog && !checkout.receipt) focusSearch(); }, [cart.phase, tab.id, dialog, checkout.receipt, focusSearch]);

  return {
    who, counters, quay, shift, bootError, cart, tab, quote, requote, checkout, search, searchRef, dialog, payBlocked, payMissing, notAdded, choose, pay, payWith,
    closePay: useCallback(() => setDialog(null), []),
    reload: () => setTurn((n) => n + 1),
    chooseCounter: (code: string) => { if (who) writeLast(who, code); setQuay(code); },
  };
}
export type Sale = ReturnType<typeof useSale>;
