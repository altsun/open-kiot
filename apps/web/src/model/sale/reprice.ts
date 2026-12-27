// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 04:16 PM Johnny Chu - Chu Hoàng Anh] L1-QUAY — MODEL thuần: nhớ giá máy chủ vừa báo cho từng dòng; lần báo giá sau khác thì trả về các mã vừa đổi giá. PORT open-pos@104b3075:react/src/features/cart/cartLogic.ts (syncCatalog, phần repriced).
//   Kiot không giữ bảng giá trên máy: giá của dòng luôn lấy từ báo giá, ở đây chỉ để BÁO cho thu ngân, không dùng để tính tiền.
import type { QuotedLine } from './api';
import { isLocked, tabById, type CartState } from './cart';

export function seePrices(s: CartState, tabId: string, quoted: readonly (Pick<QuotedLine, 'line_key' | 'unit' | 'unit_price_gross'> & { tax_code?: string })[]): { state: CartState; repriced: string[] } {
  const tab = tabById(s, tabId);
  if (!tab || isLocked(tab)) return { state: s, repriced: [] };
  const now = new Map(quoted.map((q) => [q.line_key, q]));
  const repriced = new Set<string>();
  let changed = false;
  const lines = tab.lines.map((l) => {
    const q = now.get(l.key);
    if (l.gift || !q || q.unit !== l.unit || (l.seen?.unit === q.unit && l.seen.price === q.unit_price_gross && (l.seen.tax || !q.tax_code))) return l;
    if (l.seen?.unit === q.unit && l.seen.price !== q.unit_price_gross) repriced.add(l.sku); // đổi ĐVT thì giá khác là lẽ thường, không báo
    changed = true; // thuế giữ số thấy lần đầu, để lần kiểm giỏ báo cho thu ngân (verify.ts)
    return { ...l, seen: { unit: q.unit, price: q.unit_price_gross, tax: l.seen?.tax ?? q.tax_code } };
  });
  return changed ? { state: { ...s, tabs: s.tabs.map((t) => (t.id === tabId ? { ...t, lines } : t)) }, repriced: [...repriced] } : { state: s, repriced: [] };
}
