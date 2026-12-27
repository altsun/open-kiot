// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 06:35 PM Johnny Chu - Chu Hoàng Anh] L1-DIEM — MODEL thuần: điểm thành viên ở màn bán. Điểm, hạng, giá quà, điểm sẽ tích đều do máy chủ trả; máy bán chỉ giữ quà khách chọn (retail.point-redemption). Theo open-pos@104b3075:react/src/features/loyalty/{useTabLoyalty,formatPoints}.ts.
import { fromScaled, toScaled } from '@open-kiot/retail-kernel';
import { isLocked, tabById, type CartState, type CartTab } from './cart';
import type { Fmt } from './money';

/** Điểm đơn đang mở sẽ tích; `multiplier` là hệ số của hạng. */
export interface PointsPreview { earn: number; label: string; tier: string; multiplier: string }
export interface RedeemChoice { key: string; kind: 'gift' | 'voucher'; name: string; points: number; can_redeem: boolean; sku: string; item_name: string; qty: number }
export interface RedeemQuote {
  available: string; points: number; left: string; choices: RedeemChoice[]; gifts: { key: string; line_key: string }[];
  problems: { code: string; key: string; message: string }[]; voucher: { code: string; name: string; amount: string } | null;
}
export interface PointVoucher { code: string; name: string; min_order: string }
/** Sổ điểm của khách đã có mã. */
export interface PointAccount {
  enabled: boolean; label: string; available: string; tier: { name: string }; next_tier: { name: string; points: string } | null;
  expiring_soon: { points: string; at: string } | null; vouchers: PointVoucher[];
}

/** Tối đa 2 số lẻ, không làm tròn lên số điểm khách đang có. */
export const showPoints = (v: string | number, f: Fmt = {}): string => (Math.round(Number(v) * 100) / 100).toLocaleString(f.locale === 'en' ? 'en-US' : 'vi-VN', { maximumFractionDigits: 2 });
const P = (v: string) => toScaled(v, 2);
/** Điểm còn lại nếu lấy thêm số quà đang chọn; không xuống dưới 0. */
export const leftAfter = (available: string, picked: readonly RedeemChoice[]): string => {
  const left = picked.reduce((t, c) => t - BigInt(c.points) * 100n, P(available));
  return fromScaled(left > 0n ? left : 0n, 2);
};
export const enough = (points: number, have: string): boolean => BigInt(points) * 100n <= P(have);

export const pickedOf = (t: Pick<CartTab, 'redeem'>): string[] => t.redeem ?? [];
/** Chọn / bỏ một phần thưởng của hoá đơn; hoá đơn đang chờ xác nhận thì giữ nguyên. */
export function toggleRedeem(s: CartState, tabId: string, key: string): CartState {
  const t = tabById(s, tabId);
  if (!t || isLocked(t) || !t.customer) return s;
  const cur = pickedOf(t);
  return setRedeem(s, tabId, cur.includes(key) ? cur.filter((x) => x !== key) : [...cur, key]);
}
export function setRedeem(s: CartState, tabId: string, keys: string[]): CartState {
  const t = tabById(s, tabId);
  if (!t || isLocked(t)) return s;
  return { ...s, tabs: s.tabs.map((x) => { if (x.id !== tabId) return x; const { redeem: _old, ...rest } = x; return keys.length ? { ...rest, redeem: keys } : rest; }) };
}
/** Phần gửi kèm báo giá và đơn; đổi điểm phải có khách. */
export const redeemFields = (t: Pick<CartTab, 'redeem' | 'customer'>): { redeem?: string[] } => (t.customer && t.redeem?.length ? { redeem: t.redeem } : {});
