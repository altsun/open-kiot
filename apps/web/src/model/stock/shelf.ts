// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 05:17 PM Johnny Chu - Chu Hoàng Anh] L4-MAN-KE — MODEL thuần của màn Sắp xếp kệ kiểm kho. PORT open-pos@104b3075:react/src/features/thietLap/thietLap.ts:168-277 (unplaced, shelvesFromGroups, parseShelfSheet, moveSku, moveShelf).
import { sumQty } from '../sale/money';
import type { StockRow } from './api';
import { fold } from './rows';
import type { Cell } from './sheet';

export interface Shelf { name: string; skus: string[] }
/** Kệ trên trình sửa: `id` giữ ô đang gõ khi đổi chỗ kệ. */
export interface EditShelf extends Shelf { id: string; closed: boolean }
export interface Product { name: string; qty: string; group: string }
export interface Stock { products: ReadonlyMap<string, Product>; /** Thứ tự mặc định: theo tên nhóm hàng rồi theo mã; chưa có nhóm thì cuối. */ order: string[] }
let n = 0;
export const shelf = (name: string, skus: string[], closed = false): EditShelf => ({ id: `k${++n}`, name, skus, closed });
export const MAX_NAME = 60;

/** Một mã nằm ở nhiều kho thì cộng lại: người kiểm đi một vòng cửa hàng. */
export function stockOfShop(rows: readonly StockRow[]): Stock {
  const products = new Map<string, Product>();
  for (const r of rows) { const p = products.get(r.sku); products.set(r.sku, { name: r.name, group: r.group, qty: p ? sumQty([p.qty, r.qty]) : r.qty }); }
  const key = (sku: string) => products.get(sku)!.group;
  return { products, order: [...products.keys()].sort((a, b) => Number(!key(a)) - Number(!key(b)) || key(a).localeCompare(key(b), 'vi') || (a < b ? -1 : 1)) };
}
export function unplaced(order: readonly string[], shelves: readonly Shelf[]): string[] {
  const on = new Set(shelves.flatMap((s) => s.skus));
  return order.filter((k) => !on.has(k));
}
/** Mỗi nhóm hàng một kệ, thu gọn sẵn. */
export function fromGroups(s: Stock, noGroup: string): EditShelf[] {
  const m = new Map<string, EditShelf>();
  for (const k of s.order) { const g = s.products.get(k)!.group || noGroup; if (!m.has(g)) m.set(g, shelf(g.slice(0, MAX_NAME), [], true)); m.get(g)!.skus.push(k); }
  return [...m.values()];
}
/** Bỏ mã khỏi chỗ cũ rồi chèn vào kệ `to` trước mã `before`; bỏ trống `before` = cuối kệ. */
export function moveSku(shelves: readonly EditShelf[], sku: string, to: string, before?: string): EditShelf[] {
  if (before === sku || !shelves.some((s) => s.id === to)) return [...shelves];
  return shelves.map((s) => {
    const skus = s.skus.filter((k) => k !== sku);
    if (s.id !== to) return { ...s, skus };
    const at = before === undefined ? -1 : skus.indexOf(before);
    return { ...s, skus: at < 0 ? [...skus, sku] : [...skus.slice(0, at), sku, ...skus.slice(at)] };
  });
}
export function moveShelf(shelves: readonly EditShelf[], from: number, to: number): EditShelf[] {
  const next = [...shelves];
  if (from < 0 || to < 0 || from >= next.length || to >= next.length) return next;
  next.splice(to, 0, ...next.splice(from, 1));
  return next;
}
/** Tách từ một mã: phần từ mã đó trở xuống thành kệ mới ngay dưới. */
export function splitShelf(shelves: readonly EditShelf[], id: string, sku: string, name: string): EditShelf[] {
  return shelves.flatMap((s) => { const at = s.id === id ? s.skus.indexOf(sku) : -1; return at <= 0 ? [s] : [{ ...s, skus: s.skus.slice(0, at) }, shelf(name, s.skus.slice(at))]; });
}
export const templateSheet = (shelves: readonly Shelf[], un: readonly string[], s: Stock, head: string[]): Cell[][] => [head, ...shelves.flatMap((x) => x.skus.map((k) => [k, s.products.get(k)?.name ?? '', x.name])), ...un.map((k) => [k, s.products.get(k)?.name ?? '', ''])];

export type Imported = { error: 'no_header' | 'no_sku' } | { shelves: EditShelf[]; count: number; dup: number; unknown: number; names: Map<string, string> };
const SKU = ['ma hang', 'ma', 'sku', 'ma sp', 'ma san pham'], SHELF = ['ke', 'ten ke', 'vi tri'], NAME = ['ten hang', 'ten', 'ten sp', 'ten san pham'];
/** Dòng tiêu đề nằm trong 20 dòng đầu. Ô Kệ trống lấy kệ dòng trên; không có cột Kệ thì vào một kệ; mã trùng giữ lần đầu. */
export function parseShelves(rows: readonly (readonly string[])[], products: ReadonlyMap<string, Product>, one: string, first: string): Imported {
  const is = (words: string[]) => (c: string | undefined) => words.includes(fold(c ?? '').trim());
  const hr = rows.slice(0, 20).findIndex((r) => r.some(is(SKU)));
  if (hr < 0) return { error: 'no_header' };
  const head = rows[hr]!, cSku = head.findIndex(is(SKU)), cShelf = head.findIndex(is(SHELF)), cName = head.findIndex(is(NAME));
  const by = new Map<string, EditShelf>(), seen = new Set<string>(), names = new Map<string, string>();
  let cur = cShelf < 0 ? one : '', dup = 0, unknown = 0;
  for (const r of rows.slice(hr + 1)) {
    const at = (c: number) => (c < 0 ? '' : (r[c] ?? '').trim()), sku = at(cSku);
    if (at(cShelf)) cur = at(cShelf).slice(0, MAX_NAME);
    if (!sku) continue;
    if (seen.has(sku)) { dup++; continue; }
    seen.add(sku);
    if (!products.has(sku)) { unknown++; if (at(cName)) names.set(sku, at(cName)); }
    const name = cur || first;
    if (!by.has(name)) by.set(name, shelf(name, []));
    by.get(name)!.skus.push(sku);
  }
  return seen.size === 0 ? { error: 'no_sku' } : { shelves: [...by.values()], count: seen.size, dup, unknown, names };
}
