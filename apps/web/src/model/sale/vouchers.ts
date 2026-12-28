// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 07:13 PM Johnny Chu - Chu Hoàng Anh] L1-VOUCHER — MODEL thuần: voucher của cửa hàng và của hãng khách dùng ở hoá đơn. Mã dùng được không, trừ bao nhiêu đều do máy chủ trả (retail.shop-voucher); máy bán chỉ giữ mã đã chọn. Theo open-pos@104b3075:react/src/features/voucher/shopVoucher.ts.
import { isLocked, tabById, type CartState, type CartTab } from './cart';
import { showMoney, showQty, sign, type Fmt } from './money';
import type { ShellT } from '@bizcity/web-shell/i18n-core';

export interface VoucherCard { code: string; name: string; issuer: string; discount_type: string; discount_value: string; max_discount: string; min_order: string; expires_on: string | null }
export interface VoucherUsed { code: string; name: string; issuer: string; amount: string }
/** `due`: khách còn phải trả sau khi voucher hãng trả thay `brand_paid`. */
export interface VoucherQuote { owned: (VoucherCard & { block: string; message: string })[]; used: VoucherUsed[]; errors: { code: string; error: string; message: string }[]; brand_paid: string; due: string }
/** Voucher của đơn đã lưu: đã dùng, và mã phát cho lần mua sau. */
export interface SaleVouchers { used: VoucherUsed[]; issued: VoucherCard[] }

/** Máy chủ nhận tối đa 10 mã một đơn, mỗi mã 3 đến 64 chữ. */
export const MAX_VOUCHERS = 10;
export const cleanCode = (raw: string): string => raw.trim().toUpperCase();
export const codeOk = (raw: string): boolean => { const n = cleanCode(raw).length; return n >= 3 && n <= 64; };
export const vouchersOf = (t: Pick<CartTab, 'vouchers'>): string[] => t.vouchers ?? [];

/** Thêm / bỏ mã; voucher phải đi cùng khách, hoá đơn đang chờ xác nhận thì giữ nguyên. */
export function setVouchers(s: CartState, tabId: string, codes: readonly string[]): CartState {
  const t = tabById(s, tabId);
  if (!t || isLocked(t) || !t.customer) return s;
  const list = [...new Set(codes.map(cleanCode).filter(Boolean))].slice(0, MAX_VOUCHERS);
  return { ...s, tabs: s.tabs.map((x) => { if (x.id !== tabId) return x; const { vouchers: _old, ...rest } = x; return list.length ? { ...rest, vouchers: list } : rest; }) };
}
export const addVoucher = (s: CartState, tabId: string, code: string): CartState => { const t = tabById(s, tabId); return t ? setVouchers(s, tabId, [...vouchersOf(t), code]) : s; };
export const dropVoucher = (s: CartState, tabId: string, code: string): CartState => { const t = tabById(s, tabId); return t ? setVouchers(s, tabId, vouchersOf(t).filter((c) => c !== code)) : s; };

/** Phần gửi kèm báo giá: mọi mã đã chọn, để máy chủ nói mã nào không dùng được. */
export const voucherFields = (t: Pick<CartTab, 'vouchers' | 'customer'>): { vouchers?: string[] } => (t.customer && t.vouchers?.length ? { vouchers: t.vouchers } : {});
/** Phần đi vào đơn: chỉ mã máy chủ đã áp, đúng thứ tự thu ngân chọn, và tiền voucher hãng trả thay. */
export interface VoucherPay { codes: string[]; paid: string }
export const voucherPay = (t: Pick<CartTab, 'vouchers'>, q: VoucherQuote | null | undefined): VoucherPay | undefined => {
  const codes = q ? vouchersOf(t).filter((c) => q.used.some((u) => u.code === c)) : [];
  return codes.length ? { codes, paid: q!.brand_paid } : undefined;
};

/** Phần thu bằng voucher giấy của đơn đã lập. */
export interface PaperPaid { name: string; count: number; denomination: string }
/** Tên một phần thu: voucher giấy ghi loại và số tờ. */
export const paidName = (p: { method: string; voucher?: PaperPaid }, t: ShellT): string => (p.voucher ? t('pv_times', { name: p.voucher.name, n: p.voucher.count }) : t(`method.${p.method}`));

/** Bỏ khỏi danh sách khoản tiền các dòng do voucher hãng trả, để ghi riêng theo mã và tên đợt. */
export function withoutBrand<P extends { method: string; amount: string; voucher?: PaperPaid }>(payments: readonly P[], used: readonly VoucherUsed[]): P[] {
  const brand = used.filter((u) => u.issuer === 'brand').map((u) => u.amount);
  return payments.filter((p) => { const i = p.method === 'VOUCHER' && !p.voucher ? brand.indexOf(p.amount) : -1; if (i >= 0) brand.splice(i, 1); return i < 0; });
}

/** "50.000đ" hoặc "Giảm 10%, tối đa 50.000đ". */
export function voucherValue(v: Pick<VoucherCard, 'discount_type' | 'discount_value' | 'max_discount'>, t: ShellT, f: Fmt): string {
  if (v.discount_type !== 'percent') return `${showMoney(v.discount_value, f)}đ`;
  return t(sign(v.max_discount) > 0 ? 'vc_percent_max' : 'vc_percent', { n: showQty(v.discount_value, f), max: showMoney(v.max_discount, f) });
}
export const voucherDay = (d: string | null): string => (d ?? '').split('-').reverse().join('/');
