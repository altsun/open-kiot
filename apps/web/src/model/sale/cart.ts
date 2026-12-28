// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 11:10 AM Johnny Chu - Chu Hoàng Anh] P3-2 — MODEL thuần: giỏ nhiều tab. Không React, không fetch, không tính tiền (tiền do kiot.sale.quote trả).
//   Theo open-pos@104b3075:react/src/features/cart/cartLogic.ts (tab, hạn 8 giờ, tối đa 10 tab); viết lại vì giỏ Kiot không giữ giá, thuế, khuyến mại.
//   Tab đang có ý định trả tiền (`attempt`) bị khoá: sửa giỏ lúc chưa rõ kết quả là mất đường gửi lại đúng nội dung.
import type { ScannedLot } from './lot';
import { SCALE, fromScaled, isWholeQty, qtyDecimalsOf, qtyForUnit, toScaled } from '@open-kiot/retail-kernel';
import type { Attempt } from './attempt';
import type { CartCustomer } from './customer';
import type { Exchange } from './exchange';
import type { OnlineBill } from '../online/bill';
import type { ManualDiscount } from './manual';
import type { PromoPick } from './promo';
import type { PayChoice } from './split';

export const MAX_TABS = 10;
export const TAB_TTL_MS = 8 * 3600_000;

export interface SaleUnit { unit: string; ratio: string; price_gross: string | null; /** Được bán số lẻ (L1-SO-LE); giỏ lưu từ trước thì chưa có = chỉ số nguyên. */ decimal?: boolean }
/** Một mặt hàng tìm được (hợp đồng v0 `kiot.sale.search-items`). */
export interface FoundItem {
  item_id: string; sku: string; barcodes: string[]; name: string; tax_code: string | null; qty_available: string; units: SaleUnit[]; exact?: boolean;
  /** Mã quy định không được bán: tìm vẫn thấy, thêm vào giỏ thì chặn. */ not_for_sale?: boolean; /** Có khi quét mã vạch dán theo lô. */ lot?: ScannedLot;
}
export interface CartLine { key: string; itemId: string; sku: string; name: string; unit: string; units: SaleUnit[]; qty: string; available: string; /** Giảm tay / quà tay luôn đi kèm lý do (manual.ts). */ discount?: ManualDiscount; gift?: true; reason?: string; /** Giá máy chủ báo lần gần nhất, chỉ để báo mã vừa đổi giá (reprice.ts). */ seen?: { unit: string; price: string; tax?: string } }
/** `payMethod`: ô "Hình thức TT" của hoá đơn; không có = chưa chọn (hoá đơn mới luôn trống, không mặc định Tiền mặt — cartLogic.ts:104). */
export interface CartTab { id: string; no: number; lines: CartLine[]; touchedAt: number; payMethod?: PayChoice; customer?: CartCustomer; promo?: PromoPick; /** Phần thưởng đổi bằng điểm (points.ts). */ redeem?: string[]; /** Mã voucher cửa hàng / hãng (vouchers.ts). */ vouchers?: string[]; /** Ghi chú tổng, nguồn bán đã chọn (extras.ts). */ note?: string; source?: string; /** Hoá đơn đổi hàng: phần hàng trả đi cùng. */ exchange?: Exchange; /** Hoá đơn của một đơn online: chốt đơn gửi kèm mã, máy chủ hoàn tất đơn online cùng lúc (L2-ONLINE-BAN). */ online?: OnlineBill; attempt?: Attempt; /** Tiền ship khách trả, đồng nguyên; không có = không thu (ship.ts). */ ship?: string }
export interface CartState { v: 1; tabs: CartTab[]; activeId: string }

export interface Env { now: number; id: () => string }

const blank = (no: number, env: Env): CartTab => ({ id: env.id(), no, lines: [], touchedAt: env.now });

export function emptyCart(env: Env): CartState {
  const t = blank(1, env);
  return { v: 1, tabs: [t], activeId: t.id };
}

export const activeTab = (s: CartState): CartTab => s.tabs.find((t) => t.id === s.activeId) ?? s.tabs[0]!;
export const tabById = (s: CartState, id: string): CartTab | undefined => s.tabs.find((t) => t.id === id);
/** Hoá đơn đang giữ một dòng, dù thu ngân đang xem hoá đơn nào. */
export const tabOfLine = (s: CartState, key: string): CartTab | undefined => s.tabs.find((t) => t.lines.some((l) => l.key === key));
export const isLocked = (t: CartTab): boolean => t.attempt !== undefined;

/** Hoá đơn mới lấy số nhỏ nhất còn trống: đóng "Hóa đơn 2" rồi mở mới thì lại là 2 (cartLogic.ts newTab). */
export function addTab(s: CartState, env: Env): CartState {
  if (s.tabs.length >= MAX_TABS) return s;
  const used = new Set(s.tabs.map((t) => t.no));
  let no = 1;
  while (used.has(no)) no++;
  const t = blank(no, env);
  return { ...s, tabs: [...s.tabs, t].sort((a, b) => a.no - b.no), activeId: t.id };
}

export const selectTab = (s: CartState, id: string): CartState => (s.tabs.some((t) => t.id === id) ? { ...s, activeId: id } : s);

/** Đóng tab; tab cuối cùng thì thay bằng tab trống. Tab đang khoá không đóng được. */
export function closeTab(s: CartState, id: string, env: Env): CartState {
  const i = s.tabs.findIndex((t) => t.id === id);
  if (i < 0 || isLocked(s.tabs[i]!)) return s;
  const rest = s.tabs.filter((t) => t.id !== id);
  if (rest.length === 0) return emptyCart(env);
  return { ...s, tabs: rest, activeId: s.activeId === id ? rest[Math.min(i, rest.length - 1)]!.id : s.activeId };
}

const mapTab = (s: CartState, id: string, f: (t: CartTab) => CartTab): CartState => ({ ...s, tabs: s.tabs.map((t) => (t.id === id ? f(t) : t)) });

/** Sửa dòng của một tab (bỏ trống = tab đang mở); tab khoá hoặc không còn ⇒ giữ nguyên. */
function editLines(s: CartState, env: Env, f: (lines: CartLine[]) => CartLine[], tabId?: string): CartState {
  const t = tabId === undefined ? activeTab(s) : tabById(s, tabId);
  return !t || isLocked(t) ? s : mapTab(s, t.id, (x) => ({ ...x, lines: f(x.lines), touchedAt: env.now }));
}

const plus = (a: string, b: string) => fromScaled(toScaled(a, SCALE.qty) + toScaled(b, SCALE.qty), SCALE.qty);
/** Số lượng hợp lệ: chuỗi thập phân > 0, tối đa 4 số lẻ. */
export function validQty(q: string): boolean {
  try { return toScaled(q, SCALE.qty) > 0n; } catch { return false; }
}

/** ĐVT chọn sẵn: ĐVT đầu có giá, không thì ĐVT gốc. */
export const defaultUnit = (units: readonly SaleUnit[]): string => (units.find((u) => u.price_gross !== null) ?? units[0])?.unit ?? '';

/** Thêm hàng: cùng mặt hàng cùng ĐVT thì cộng 1, không thì thêm dòng cuối. Dòng giảm tay và dòng quà không cộng dồn (cartLogic.ts:452). */
export function addItem(s: CartState, it: FoundItem, env: Env, tabId?: string): CartState {
  const unit = defaultUnit(it.units);
  const same = (l: CartLine) => l.itemId === it.item_id && l.unit === unit && !l.discount && !l.gift;
  return editLines(s, env, (lines) => {
    if (lines.some(same)) {
      return lines.map((l) => (same(l) ? { ...l, qty: plus(l.qty, '1'), available: it.qty_available } : l));
    }
    return [...lines, { key: env.id(), itemId: it.item_id, sku: it.sku, name: it.name, unit, units: it.units, qty: '1', available: it.qty_available }];
  }, tabId);
}

export const setQty = (s: CartState, key: string, qty: string, env: Env): CartState =>
  (validQty(qty) ? editLines(s, env, (ls) => ls.map((l) => (l.key === key ? { ...l, qty: fromScaled(toScaled(qty, SCALE.qty), SCALE.qty) } : l))) : s);

/** Số chữ số lẻ được gõ ở dòng này. */
export const decimalsOf = (l: Pick<CartLine, 'unit' | 'units'>): number => qtyDecimalsOf(l.units.find((u) => u.unit === l.unit)?.decimal);
/** Còn hơn 1 thì mới bớt được; 1,5 bớt 1 còn 0,5. Muốn bỏ dòng thì bấm × (LegacyCartTable.tsx nút "Bớt 1"). */
export const canLess = (l: Pick<CartLine, 'qty'>): boolean => toScaled(l.qty, SCALE.qty) > toScaled('1', SCALE.qty);
export function stepQty(s: CartState, key: string, delta: '1' | '-1', env: Env): CartState {
  const l = activeTab(s).lines.find((x) => x.key === key);
  return !l || (delta === '-1' && !canLess(l)) ? s : setQty(s, key, plus(l.qty, delta), env);
}

/** Số lượng của dòng nếu đổi sang ĐVT này: đang lẻ mà ĐVT mới chỉ bán số nguyên thì làm tròn xuống, tối thiểu 1 (cartLogic.ts:475 qtyForUnit). */
export const qtyIn = (l: CartLine, unit: string): string => (isWholeQty(l.qty) ? l.qty : qtyForUnit(l.qty, l.units.find((u) => u.unit === unit)?.decimal));
/** Đổi ĐVT của dòng, giữ số lượng đã gõ (cartLogic.ts setUnit). */
export function setUnit(s: CartState, key: string, unit: string, env: Env): CartState {
  const cur = activeTab(s).lines.find((l) => l.key === key);
  if (!cur || cur.unit === unit || !cur.units.some((u) => u.unit === unit)) return s;
  return editLines(s, env, (ls) => ls.map((l) => (l.key === key ? { ...l, unit, qty: qtyIn(l, unit) } : l)));
}

export const removeLine = (s: CartState, key: string, env: Env): CartState => editLines(s, env, (ls) => ls.filter((l) => l.key !== key));

/** Chọn ô "Hình thức TT" cho hoá đơn đang mở. */
export function choosePay(s: CartState, payMethod: PayChoice): CartState {
  const t = activeTab(s);
  return isLocked(t) || t.payMethod === payMethod ? s : mapTab(s, t.id, (x) => ({ ...x, payMethod }));
}

/** Gắn / bỏ ý định trả tiền của một tab. */
export const putAttempt = (s: CartState, tabId: string, attempt: Attempt | undefined): CartState =>
  mapTab(s, tabId, ({ attempt: _old, ...t }) => (attempt ? { ...t, attempt } : t));

/** Bán xong / xoá giỏ: hoá đơn trống mới (mã mới), giữ số hiển thị. */
export function resetTab(s: CartState, tabId: string, env: Env): CartState {
  const old = s.tabs.find((x) => x.id === tabId);
  if (!old) return s;
  const t = blank(old.no, env);
  return { ...s, tabs: s.tabs.map((x) => (x.id === tabId ? t : x)), activeId: s.activeId === tabId ? t.id : s.activeId };
}

/** Đọc giỏ đã lưu: sai khuôn ⇒ giỏ mới; tab bỏ quên quá 8 giờ ⇒ bỏ, TRỪ tab còn ý định trả tiền chưa rõ kết quả. */
export function reviveCart(raw: unknown, env: Env): CartState {
  const s = raw as CartState | null | undefined;
  if (!s || s.v !== 1 || !Array.isArray(s.tabs) || !s.tabs.every((t) => t && typeof t.id === 'string' && Array.isArray(t.lines))) return emptyCart(env);
  const tabs = s.tabs.filter((t) => t.attempt || env.now - t.touchedAt < TAB_TTL_MS);
  if (tabs.length === 0) return emptyCart(env);
  return { v: 1, tabs, activeId: tabs.some((t) => t.id === s.activeId) ? s.activeId : tabs[0]!.id };
}

/** Khoá lưu theo đơn vị + quầy + người dùng: hai người trên cùng máy không thấy giỏ của nhau. */
export const cartScope = (p: { tenantId: string; userId: string; quay: string }): string => JSON.stringify([p.tenantId, p.quay, p.userId]);
