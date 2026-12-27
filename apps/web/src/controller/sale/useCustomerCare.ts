// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 06:22 PM Johnny Chu - Chu Hoàng Anh] L1-KHACH-QUAY — CONTROLLER quanh khách của hoá đơn: hộp Thêm khách, Sửa khách, số khách đang nợ. Khách trả về gắn vào đúng hoá đơn lúc mở hộp (SaleCustomerBlock.tsx, LegacyCustomerSearch.tsx onAdded của OpenPOS).
import { useState } from 'react';
import type { Customer, CustomersApi } from '../../model/customers/api';
import { activeTab, isLocked, tabById } from '../../model/sale/cart';
import { cartCustomerOf, fullPhone, setCustomer } from '../../model/sale/customer';
import { sign } from '../../model/sale/money';
import type { FormAsk, FormDone } from '../customers/useCustomerForm';
import { useLoaded } from '../useLoaded';
import type { CartHandle } from './useCart';

interface Opt { credit: boolean; edit: boolean; /** Đơn vừa chốt: nợ của khách có thể đã đổi. */ sold: string | null; lost: (name: string, no: number) => void; /** Hồ sơ khách vừa đổi: báo giá lại, chương trình đòi thông tin khách có thể đã đủ. */ changed: () => void }

export function useCustomerCare(api: CustomersApi, cart: CartHandle, { credit, edit, sold, lost, changed }: Opt) {
  const tab = activeTab(cart.state), c = tab.customer;
  const [asked, setAsked] = useState<{ ask: FormAsk; to: { id: string; no: number } } | null>(null);
  const [said, setSaid] = useState<{ tabId: string; how: 'added' | 'existed' | 'edited'; name: string; phone: string } | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [opening, setOpening] = useState(false);
  /** Mã để hỏi máy chủ: khách chỉ có trên đơn cũ thì mã là SĐT. */
  const code = c && (c.code ?? (c.saved ? fullPhone(c.phone) : null)) || null;
  const debt = useLoaded<string>(credit && code ? JSON.stringify([code, sold]) : null, () => api.debt(code!)).got;
  const owed = debt && 'data' in debt && sign(debt.data) > 0 ? debt.data : null; // không hỏi được thì không hiện chip, vẫn bán bình thường
  const here = { id: tab.id, no: tab.no };
  const done: FormDone = (x, how) => {
    if (!asked) return;
    const { to } = asked, at = tabById(cart.current(), to.id);
    setAsked(null);
    if (!at || isLocked(at) || at.exchange || !cart.apply((s) => setCustomer(s, cartCustomerOf(x), to.id))) { lost(x.name, to.no); return; }
    changed();
    setSaid(how === 'picked' ? null : { tabId: to.id, how, name: x.name, phone: x.phone || x.code });
  };
  return {
    ask: asked?.ask ?? null, canEdit: edit && code !== null, editOn: edit, isNew: c !== undefined && code === null, code, owed, opening, error,
    said: said?.tabId === tab.id && c ? said : null,
    openAdd: (typed: string, more: Pick<FormAsk, 'name' | 'need'> = {}) => { setSaid(null); setError(null); setAsked({ ask: { typed, ...more }, to: here }); },
    /** Đọc lại hồ sơ rồi mới mở hộp: quầy khác có thể vừa sửa. */
    openEdit: async (need?: FormAsk['need']) => {
      if (!code || opening) return;
      setOpening(true); setError(null); setSaid(null);
      try { const r: { customer: Customer } = await api.orders(code, 1, 1); setAsked({ ask: { edit: r.customer, ...(need ? { need } : {}) }, to: here }); } catch (e) { setError(e); } finally { setOpening(false); }
    },
    done, closeForm: () => setAsked(null),
  };
}
export type CustomerCare = ReturnType<typeof useCustomerCare>;
