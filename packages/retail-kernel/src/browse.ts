// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer kernel
// [2026-12-28 02:05 AM Johnny Chu - Chu Hoàng Anh] L3-DANH-MUC-BAN — duyệt hàng theo nhóm ở màn bán: cây nhóm kèm số mặt hàng, mốc ngày của Bán chạy và Tồn lâu, thứ tự hàng tồn lâu. PORT open-pos@104b3075:functions/ajax/class-tgs-pos-ajax-product.php:266-362,424-466,569-690.
import { SCALE, fromScaled, toScaled } from './decimal.js';
import { expandGroups, groupTree, type ItemGroup } from './bao-cao-ban.js';

/** Mốc của Bán chạy: số ngày lùi từ 0 giờ hôm nay. */
export const BEST_SELLING_DAYS = { today: 0, '3days': 2, '7days': 6, '30days': 29 } as const;
/** Mốc của Tồn lâu: còn tồn mà ngần này ngày không bán. */
export const IDLE_DAYS = { idle3: 3, idle7: 7 } as const;
/** Tra ngược lần bán gần nhất tối đa ngần này ngày; xa hơn coi như chưa bán lần nào. */
export const IDLE_LOOKBACK_DAYS = 180;
/** Chỉ soi các mặt hàng tồn nhiều nhất. */
export const IDLE_CANDIDATES = 400;
export const BROWSE_MAX = 200;

const DAY_MS = 86_400_000;
export const backDays = (day: string, n: number): string => new Date(Date.parse(day) - n * DAY_MS).toISOString().slice(0, 10);
const pick = <T extends object>(set: T, key: string, def: keyof T & string): keyof T & string => (Object.hasOwn(set, key) ? (key as keyof T & string) : def);
/** Mốc lạ thì về mặc định: Bán chạy 30 ngày, Tồn lâu 7 ngày. */
export const bestSellingPeriod = (p: string) => pick(BEST_SELLING_DAYS, p, '30days');
export const idlePeriod = (p: string) => pick(IDLE_DAYS, p, 'idle7');

export interface BrowseNode { code: string; name: string; parent: string | null; depth: number; /** Số mặt hàng nằm đúng ở nhóm này. */ count: number; /** Gồm cả nhóm con. */ total: number }
/** Cây nhóm trải phẳng, chỉ nhóm có hàng trong nhánh. Có chọn nhóm hiện thì chỉ còn các nhóm đó và nhóm con, nhóm mất cha lên gốc. */
export function browseTree(groups: readonly ItemGroup[], counts: ReadonlyMap<string, number>, shown: readonly string[]): BrowseNode[] {
  const open = shown.length ? new Set(expandGroups(shown, groups)) : null;
  const mine = groups.filter((g) => !open || open.has(g.code)), codes = new Set(mine.map((g) => g.code));
  return groupTree(mine).map(({ group, depth }) => ({ code: group.code, name: group.name, parent: group.parent && codes.has(group.parent) ? group.parent : null, depth,
    count: counts.get(group.code) ?? 0, total: expandGroups([group.code], mine).reduce((n, c) => n + (counts.get(c) ?? 0), 0) })).filter((n) => n.total > 0);
}

export interface StockedItem { id: string; name: string; /** Tồn theo đơn vị gốc. */ stock: string; /** Giá một đơn vị gốc; null = chưa có giá. */ price: string | null; /** Ngày bán gần nhất trong khoảng tra ngược. */ lastSold: string | null }
export interface IdleItem { id: string; /** null = không bán lần nào trong khoảng tra ngược. */ idle_days: number | null; stock_value: string }
/** Hàng còn tồn mà quá `days` ngày chưa bán: đọng vốn nhiều đứng trước, bằng nhau thì nằm lâu hơn đứng trước, rồi theo tên. */
export function idleItems(items: readonly StockedItem[], today: string, days: number): IdleItem[] {
  return items.flatMap((i) => {
    const stock = toScaled(i.stock, SCALE.qty), idle = i.lastSold === null ? null : Math.max(0, (Date.parse(today) - Date.parse(i.lastSold)) / DAY_MS);
    return stock <= 0n || (idle !== null && idle <= days) ? [] : [{ i, idle, value: stock * toScaled(i.price ?? '0', SCALE.money) }];
  }).sort((a, b) => (a.value !== b.value ? (a.value > b.value ? -1 : 1) : (b.idle ?? Infinity) !== (a.idle ?? Infinity) ? ((b.idle ?? Infinity) > (a.idle ?? Infinity) ? 1 : -1) : a.i.name < b.i.name ? -1 : a.i.name > b.i.name ? 1 : 0))
    .map(({ i, idle, value }) => ({ id: i.id, idle_days: idle, stock_value: fromScaled(value, SCALE.qty + SCALE.money) }));
}
