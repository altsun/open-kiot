// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 04:44 PM Johnny Chu - Chu Hoàng Anh] L1-KIEM-GIO — CONTROLLER cổng kiểm giỏ: hỏi tồn, ĐVT, giá, thuế mới nhất rồi mới cho mở hộp trả tiền. Có gì đổi thì giỏ đã được sửa, thu ngân đọc rồi bấm lại (SaleScreen.tsx openPayment của OpenPOS).
import { useCallback, useRef, useState, type MutableRefObject } from 'react';
import type { SaleApi } from '../../model/sale/api';
import { activeTab, removeLine, type CartTab } from '../../model/sale/cart';
import { hasIssue, verifyCart, type VerifyReport } from '../../model/sale/verify';
import type { CartHandle } from './useCart';

export function useVerify(api: SaleApi, quay: string | null, cart: CartHandle, enforceStock: MutableRefObject<boolean>, requote: () => void) {
  const [verifying, setVerifying] = useState(false);
  const [report, setReport] = useState<(VerifyReport & { tabId: string }) | null>(null);
  /** Không hỏi được số mới: vẫn cho bán, máy chủ kiểm lần cuối lúc chốt. */
  const [unchecked, setUnchecked] = useState<string | null>(null);
  const busy = useRef(false);
  const { apply, current } = cart;
  const verify = useCallback(async (next: () => void) => {
    const tab = activeTab(current());
    if (!quay || busy.current) return;
    busy.current = true;
    setVerifying(true);
    setUnchecked(null);
    try {
      const idsOf = (t: CartTab) => [...new Set(t.lines.map((l) => l.itemId))];
      let ids = idsOf(tab), fresh = await api.itemsNow(quay, ids);
      // quét thêm hàng trong lúc đang hỏi: hỏi lại cho đủ, kẻo món mới bị coi là đã ngừng bán
      while (activeTab(current()).id === tab.id && idsOf(activeTab(current())).some((id) => !ids.includes(id))) { ids = idsOf(activeTab(current())); fresh = await api.itemsNow(quay, ids); }
      if (activeTab(current()).id !== tab.id) return; // đã sang hoá đơn khác: thu ngân bấm lại ở đó
      let got: VerifyReport | null = null;
      if (!apply((s) => { const r = verifyCart(s, tab.id, fresh, enforceStock.current); got = r.report; return hasIssue(r.report) ? r.state : s; }) || !got) return;
      if (!hasIssue(got)) return next();
      setReport({ ...(got as VerifyReport), tabId: tab.id });
      requote();
    } catch {
      if (activeTab(current()).id !== tab.id) return;
      setUnchecked(tab.id);
      next(); // vé, quyền, quầy sai thì lần chốt đơn báo đúng câu của nó
    } finally { busy.current = false; setVerifying(false); }
  }, [api, quay, current, apply, enforceStock, requote]);
  const close = useCallback(() => setReport(null), []);
  return {
    verify, verifying, unchecked: unchecked === activeTab(cart.state).id, report, closeReport: close,
    dropBlocked: () => { for (const b of report?.blockers ?? []) if (b.key) apply((s, e) => removeLine(s, b.key, e)); close(); },
  };
}
