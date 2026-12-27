// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 12:09 PM Johnny Chu - Chu Hoàng Anh] L1-KHACH — MODEL thuần: khách của hoá đơn. Mã khách = SĐT; khách mới chỉ cần tên + SĐT, máy chủ gắn mã khi chốt đơn (retail.sell-on-credit R03).
import { normalizePhone } from '@open-kiot/retail-kernel';
import { activeTab, isLocked, tabById, type CartState } from './cart';

/** `code` có khi khách đã nằm trong danh mục. */
export interface CartCustomer { code?: string; name: string; phone: string; /** Máy chủ đã biết khách này (trong danh mục hoặc trên đơn cũ). */ saved?: true; address?: string; taxCode?: string; email?: string }

export const fullPhone = (raw: string): string | null => { const p = normalizePhone(raw); return /^0\d{9}$/.test(p) ? p : null; };
/** Đủ để ghi nợ: có tên và SĐT. */
export const canOwe = (c: CartCustomer | undefined): boolean => Boolean(c && c.name.trim() && fullPhone(c.phone));

/** Điểm và voucher thuộc về khách: đổi khách thì bỏ phần đổi điểm và mã voucher đã chọn (cartLogic.ts:431). */
const sameBuyer = (a: CartCustomer | undefined, b: CartCustomer): boolean => a !== undefined && (a.code ?? a.phone) === (b.code ?? b.phone);

export function setCustomer(s: CartState, c: CartCustomer | undefined, tabId?: string): CartState {
  const t = tabId === undefined ? activeTab(s) : tabById(s, tabId);
  if (!t || isLocked(t)) return s;
  return { ...s, tabs: s.tabs.map((x) => { if (x.id !== t.id) return x; const { customer: old, redeem, vouchers, ...rest } = x; if (c && sameBuyer(old, c)) return { ...rest, ...(redeem ? { redeem } : {}), ...(vouchers ? { vouchers } : {}), customer: c }; return c ? { ...rest, customer: c } : rest; }) };
}

export interface PartnerFields { partner_code?: string; partner_name?: string; partner_phone?: string }
/** Phần khách gửi kèm đơn; khách lẻ không gửi gì. */
export function partnerFields(c: CartCustomer | undefined): PartnerFields {
  if (!c) return {};
  const phone = fullPhone(c.phone);
  return { ...(c.code ? { partner_code: c.code } : {}), ...(c.name.trim() ? { partner_name: c.name.trim() } : {}), ...(phone ? { partner_phone: phone } : {}) };
}
/** Khách máy chủ trả về ⇒ khách của hoá đơn; `isNew` = máy chủ mới kiểm SĐT, chưa lưu ai. Chưa vào danh mục thì đi cùng đơn bằng tên + SĐT. */
export const cartCustomerOf = (c: { isNew?: boolean;  code: string; name: string; phone: string; in_catalog: boolean; address?: string; tax_code?: string; email?: string }): CartCustomer =>
  ({ ...(c.in_catalog ? { code: c.code } : {}), name: c.name, phone: c.phone || (fullPhone(c.code) ?? ''), ...(c.isNew ? {} : { saved: true as const }),
    ...(c.address ? { address: c.address } : {}), ...(c.tax_code ? { taxCode: c.tax_code } : {}), ...(c.email ? { email: c.email } : {}) });
/** Khách của một đơn đã lưu. Mã trùng SĐT thì chỉ mang tên + SĐT: khách đó có thể chưa vào danh mục. */
export const customerOf = (o: { partner_code: string; partner_name: string; partner_phone: string }): CartCustomer | undefined =>
  (!o.partner_phone ? undefined : { ...(o.partner_code && o.partner_code !== o.partner_phone ? { code: o.partner_code } : {}), name: o.partner_name, phone: o.partner_phone, saved: true });
