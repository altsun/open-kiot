// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 04:44 PM Johnny Chu - Chu Hoàng Anh] L1-KIEM-GIO — MODEL thuần: kiểm giỏ trước khi mở hộp trả tiền. PORT open-pos@104b3075:react/packages/pos-core/src/verify.ts và react/src/features/checkout/verifyCart.ts:
//   tự sửa những gì sửa được (ĐVT, số lượng, giá, thuế) rồi báo một lượt; chỉ chặn khi thật sự không bán được. Số lượng tính bằng số nguyên theo thang của kernel, không dùng số thực.
//   Khác OpenPOS: hàng chưa khai thuế, chưa có giá hoặc đã ngừng bán thì chặn ngay ở đây vì máy chủ của Kiot không nhận.
import { SCALE, fromScaled, toScaled } from '@open-kiot/retail-kernel';
import { defaultUnit, isLocked, tabById, type CartLine, type CartState, type FoundItem, type SaleUnit } from './cart';

export type IssueCode = 'unit_gone' | 'unit_down' | 'qty_down' | 'price' | 'tax' | 'gone' | 'no_tax' | 'no_price' | 'out' | 'held_tabs' | 'held_same' | 'short';
export interface Issue { code: IssueCode; key: string; sku: string; name: string; params: Record<string, string> }
export interface VerifyReport { changes: Issue[]; blockers: Issue[] }

const Q = (v: string) => toScaled(v, SCALE.qty), R = (v: string) => toScaled(v, SCALE.ratio), ONE = 10n ** BigInt(SCALE.ratio);
const q = (v: bigint) => fromScaled(v, SCALE.qty);
/** Lượng theo ĐVT gốc (thang số lượng). */
const inBase = (qty: string, u: Pick<SaleUnit, 'ratio'>) => (Q(qty) * R(u.ratio)) / ONE;
const unitOf = (l: CartLine, units = l.units) => units.find((u) => u.unit === l.unit);
const baseOf = (l: CartLine) => inBase(l.qty, unitOf(l) ?? { ratio: '1' });
/** Bao nhiêu ĐVT nguyên nằm trong một lượng gốc. */
const fits = (base: bigint, u: SaleUnit) => (base * ONE) / R(u.ratio) / Q('1');
const whole = (n: bigint) => q(n * Q('1'));

export function verifyCart(s: CartState, tabId: string, fresh: readonly FoundItem[], enforceStock: boolean): { state: CartState; report: VerifyReport } {
  const tab = tabById(s, tabId), report: VerifyReport = { changes: [], blockers: [] };
  if (!tab || isLocked(tab)) return { state: s, report };
  const items = new Map(fresh.map((f) => [f.item_id, f]));
  const heldBy = (id: string) => s.tabs.filter((t) => t.id !== tabId).flatMap((t) => t.lines).filter((l) => l.itemId === id).reduce((t, l) => t + baseOf(l), 0n);
  const lines = tab.lines.map((old): CartLine => {
    const f = items.get(old.itemId);
    const say = (to: Issue[], code: IssueCode, params: Record<string, string> = {}) => { to.push({ code, key: old.key, sku: old.sku, name: old.name, params }); };
    const stop = (code: IssueCode, params?: Record<string, string>) => { say(report.blockers, code, params); return old; };
    if (!f) return stop('gone');
    if (f.tax_code === null) return stop('no_tax');
    const want = baseOf(old), stock = Q(f.qty_available), tabs = heldBy(old.itemId);
    const same = tab.lines.filter((l) => l !== old && l.itemId === old.itemId).reduce((t, l) => t + baseOf(l), 0n);
    const free = stock - tabs - same;
    if (enforceStock && free <= 0n) {
      if (stock <= 0n) return stop('out');
      return same > 0n ? stop('held_same', { stock: q(stock), need: q(same + want) }) : stop('held_tabs', { stock: q(stock), held: q(tabs) });
    }
    const l: CartLine = { ...old, units: f.units, available: f.qty_available };
    let u = unitOf(l);
    if (!u) {
      u = f.units.find((x) => x.unit === defaultUnit(f.units))!;
      const n = fits(want, u);
      l.qty = whole(n > 0n ? n : 1n); l.unit = u.unit;
      say(report.changes, 'unit_gone', { from: old.unit, qty: l.qty, to: u.unit });
    }
    const max = () => fits(free, u!);
    if (enforceStock && inBase('1', u) > free) { // không đủ một thùng ⇒ xuống ĐVT lớn nhất còn bán được
      const less = f.units.filter((x) => (l.gift || x.price_gross !== null) && inBase('1', x) <= free).sort((a, b) => (R(b.ratio) > R(a.ratio) ? 1 : -1))[0];
      if (!less) return stop('short', { stock: q(free), unit: u.unit });
      say(report.changes, 'unit_down', { stock: q(free), from: u.unit, to: less.unit });
      const before = want < free ? want : free;
      u = less; l.unit = less.unit; l.qty = whole(fits(before, less));
    }
    if (u.price_gross === null && !l.gift) return stop('no_price', { unit: u.unit });
    if (enforceStock && inBase(l.qty, u) > free) {
      say(report.changes, 'qty_down', { from: l.qty, to: whole(max()), unit: u.unit, stock: q(free) });
      l.qty = whole(max());
    }
    if (l.gift || !old.seen) return l;
    if (old.seen.unit === u.unit && old.seen.price !== u.price_gross) say(report.changes, 'price', { from: old.seen.price, to: u.price_gross!, unit: u.unit });
    if (old.seen.tax && old.seen.tax !== f.tax_code) say(report.changes, 'tax', { from: old.seen.tax, to: f.tax_code });
    return { ...l, seen: { unit: u.unit, price: u.price_gross!, tax: f.tax_code } };
  });
  return { state: { ...s, tabs: s.tabs.map((t) => (t.id === tabId ? { ...t, lines } : t)) }, report };
}

export const hasIssue = (r: VerifyReport): boolean => r.changes.length + r.blockers.length > 0;
