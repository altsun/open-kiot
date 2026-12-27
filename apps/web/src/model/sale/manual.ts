// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 12:09 PM Johnny Chu - Chu Hoàng Anh] L1-KHACH — MODEL thuần: giảm tay và quà tay của một dòng, theo open-pos@104b3075:react/src/features/cart/cartLogic.ts (cleanReason, setDiscount, addManualGift).
//   Giảm là số thu ngân NHẬP (% hoặc tiền) đổi ra tiền gồm thuế của dòng; thành tiền, thuế vẫn do máy chủ tính. Quyền và lý do máy chủ kiểm lại (retail.counter-scope R05).
import { SCALE, divRound, fromScaled, toScaled } from '@open-kiot/retail-kernel';
import { activeTab, isLocked, tabById, tabOfLine, validQty, type CartLine, type CartState, type Env, type FoundItem } from './cart';

export interface ManualDiscount { kind: 'percent' | 'amount'; value: string }
export const REASON_MAX = 200;

/** Lý do gõ tự do 1–200 ký tự; ngoài khoảng ⇒ null. */
export const cleanReason = (text: string | undefined): string | null => {
  const r = (text ?? '').trim().replace(/\s+/g, ' ');
  return r.length >= 1 && r.length <= REASON_MAX ? r : null;
};

const M = (v: string) => toScaled(v, SCALE.money);
/** Tiền niêm yết của dòng ở thang giá (2) + số lượng (4). */
const exact = (l: CartLine) => M(l.units.find((u) => u.unit === l.unit)?.price_gross ?? '0') * toScaled(l.qty, SCALE.qty);
const TO_MONEY = 10n ** BigInt(SCALE.qty);

/** Tiền giảm gửi máy chủ, 2 số lẻ. Giảm theo tiền mà dòng nhỏ lại thì không giảm quá tiền dòng. */
export function discountOf(l: CartLine): string {
  if (!l.discount || l.gift) return '0';
  const gross = exact(l);
  if (l.discount.kind === 'percent') return fromScaled(divRound(gross * M(l.discount.value), TO_MONEY * 10_000n), SCALE.money);
  const max = gross / TO_MONEY, v = M(l.discount.value);
  return fromScaled(v > max ? max : v, SCALE.money);
}

function editLine(s: CartState, key: string, env: Env, f: (l: CartLine) => CartLine): CartState {
  const t = tabOfLine(s, key);
  if (!t || isLocked(t)) return s;
  return { ...s, tabs: s.tabs.map((x) => (x.id === t.id ? { ...x, touchedAt: env.now, lines: x.lines.map((l) => (l.key === key ? f(l) : l)) } : x)) };
}

/** % trong (0, 100], tiền trong (0, tiền dòng]. */
export function validDiscount(l: CartLine, d: ManualDiscount): boolean {
  let v: bigint;
  try { v = M(d.value); } catch { return false; }
  return v > 0n && (d.kind === 'percent' ? v <= 10_000n : v * TO_MONEY <= exact(l));
}

/** Đặt giảm tay kèm lý do; `null` = bỏ giảm và lý do. Thiếu lý do hoặc số sai ⇒ giữ nguyên. */
export function setDiscount(s: CartState, key: string, d: ManualDiscount | null, reason: string | undefined, env: Env): CartState {
  const cur = tabOfLine(s, key)?.lines.find((l) => l.key === key);
  if (!cur || cur.gift) return s;
  if (!d) return cur.discount ? editLine(s, key, env, ({ discount: _d, reason: _r, ...l }) => l) : s;
  const r = cleanReason(reason);
  return r && validDiscount(cur, d) ? editLine(s, key, env, (l) => ({ ...l, discount: d, reason: r })) : s;
}

/** Quà ngoài chương trình: dòng riêng 0đ, không gộp với dòng bán cùng mã. */
export function addGift(s: CartState, it: FoundItem, g: { unit: string; qty: string; reason: string }, env: Env, tabId?: string): CartState {
  const t = tabId === undefined ? activeTab(s) : tabById(s, tabId), r = cleanReason(g.reason);
  if (!t || isLocked(t) || !r || !validQty(g.qty) || !it.units.some((u) => u.unit === g.unit)) return s;
  const line: CartLine = { key: env.id(), itemId: it.item_id, sku: it.sku, name: it.name, unit: g.unit, units: it.units, qty: g.qty, available: it.qty_available, gift: true, reason: r };
  return { ...s, tabs: s.tabs.map((x) => (x.id === t.id ? { ...x, lines: [...x.lines, line], touchedAt: env.now } : x)) };
}
