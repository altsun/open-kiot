// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 11:08 AM Johnny Chu - Chu Hoàng Anh] P3-2 — CONTROLLER trả tiền: pay() lập ý định (khoá + nội dung) rồi gửi; resend() gửi lại nguyên ý định đã lưu.
//   Ý định nằm trong IndexedDB TRƯỚC khi yêu cầu rời máy (FR05): tắt trình duyệt lúc đang gửi thì lần mở sau vẫn có đúng khoá để hỏi máy chủ.
import { useCallback, useEffect, useRef, useState } from 'react';
import { saleKey } from '../../model/http';
import type { Quote, Receipt, SaleApi } from '../../model/sale/api';
import { RETRY_WAITS_MS, classify, isExpired, markSent, newAttempt, recordedSale, type Owe, type PaymentPart } from '../../model/sale/attempt';
import { activeTab, isLocked, putAttempt, resetTab, type CartTab } from '../../model/sale/cart';
import type { PromoAsk } from '../../model/sale/promo';
import type { VoucherPay } from '../../model/sale/vouchers';
import type { CartHandle } from './useCart';

export interface Failure { tabId: string; error: unknown }

export function useCheckout(api: SaleApi, quay: string | null, cart: CartHandle, onRejected: () => void, promoOf: (tab: CartTab) => PromoAsk | undefined, sourceFor: (tab: CartTab) => string | undefined, voucherOf: (tab: CartTab) => VoucherPay | undefined, shipFor: (tab: CartTab) => string, /** Báo giá đang hiện, khi cửa hàng cho bán lúc mất mạng. */ shownNow: () => Quote | undefined) {
  const { apply, current, flush } = cart;
  /** tab ⇒ lượt gửi đang chạy (1 = lần đầu). */
  const [sending, setSending] = useState<Record<string, number>>({});
  const [failure, setFailure] = useState<Failure | null>(null);
  const [receipts, setReceipts] = useState<{ receipt: Receipt; sends: number }[]>([]);
  const busy = useRef(new Set<string>());
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);

  const send = useCallback(async (tabId: string) => {
    if (busy.current.has(tabId)) return;
    busy.current.add(tabId);
    setFailure((f) => (f?.tabId === tabId ? null : f));
    try {
      for (let n = 1; alive.current; n++) {
        const a = current().tabs.find((t) => t.id === tabId)?.attempt;
        if (!a || isExpired(a, Date.now())) return;
        const sent = markSent(a);
        setSending((s) => ({ ...s, [tabId]: n }));
        apply((s) => putAttempt(s, tabId, sent));
        await flush();
        try {
          // Khoá này đã có đơn ⇒ lấy đúng đơn đó làm biên nhận; đọc đơn không được thì giỏ vẫn khoá, bấm Gửi lại để đọc tiếp
          const r = await (sent.exchange ? api.exchange(sent.exchange, sent.body, sent.key) : api.confirm(sent.body, sent.key, sent.shown))
            .catch((error: unknown) => { const id = recordedSale(error); if (!id) throw error; return api.sale(id).catch(() => { throw error; }); });
          apply((s, e) => resetTab(s, tabId, e));
          await flush();
          setReceipts((x) => [...x, { receipt: { ...r, partner_name: r.partner_name || sent.body.partner_name }, sends: sent.sends }]);
          return;
        } catch (error) {
          if (classify(error, sent.sends) === 'rejected') {
            apply((s) => putAttempt(s, tabId, undefined));
            await flush();
            setFailure({ tabId, error });
            onRejected();
            return;
          }
          const wait = RETRY_WAITS_MS[n - 1];
          if (wait === undefined) { setFailure({ tabId, error }); return; }
          await new Promise((r) => setTimeout(r, wait));
        }
      }
    } finally {
      busy.current.delete(tabId);
      setSending(({ [tabId]: _done, ...rest }) => rest);
    }
  }, [api, apply, current, flush, onRejected]);

  /** Một lần bấm = một ý định. Đọc giỏ từ ref: bấm đôi thì lần hai thấy tab đã khoá và không làm gì. */
  const pay = useCallback((parts: PaymentPart[], due: string, owe?: Owe) => {
    const tab = activeTab(current());
    if (!quay || isLocked(tab) || tab.lines.length === 0) return;
    const a = newAttempt(quay, tab, parts, due, { now: Date.now(), id: () => saleKey(Date.now()) }, owe, promoOf(tab), sourceFor(tab), voucherOf(tab), shipFor(tab)), shown = shownNow();
    apply((s) => putAttempt(s, tab.id, shown ? { ...a, shown } : a));
    void send(tab.id);
  }, [quay, current, apply, send, promoOf, sourceFor, voucherOf, shipFor, shownNow]);

  return {
    pay, resend: send, sending, failure, receipt: receipts[0] ?? null,
    nextReceipt: useCallback(() => setReceipts((x) => x.slice(1)), []),
    /** Đơn chờ chuyển khoản đã nhận tiền ⇒ hiện kết quả với số mới. */
    settled: useCallback((r: Receipt) => setReceipts((x) => x.map((e) => (e.receipt.sale_id === r.sale_id ? { ...e, receipt: r } : e))), []),
    clearFailure: useCallback(() => setFailure(null), []),
    /** Bỏ một ý định đã quá hạn khoá, sau khi người đã tra đơn. */
    drop: useCallback((tabId: string) => apply((s) => putAttempt(s, tabId, undefined)), [apply]),
  };
}
