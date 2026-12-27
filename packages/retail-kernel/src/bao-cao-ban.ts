// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer kernel
// [2026-12-27 08:03 PM Johnny Chu - Chu Hoàng Anh] L4-BCB-1 — luật thuần của báo cáo bán hàng: khoảng ngày, cây nhóm hàng, tỉ trọng theo ngày. PORT open-pos@104b3075:react/src/features/reports/salesFacts.ts, open-ketoan@e387cf7f4:modules/pos/api/domain/sales-report.ts.
import { divRound, fromScaled, SCALE, toScaled } from './decimal.js';

/** Khoảng ngày tối đa của một báo cáo, tính cả hai đầu. */
export const REPORT_MAX_DAYS = 92;
const DAY = /^\d{4}-\d{2}-\d{2}$/, DAY_MS = 86_400_000;
const isDay = (d: string) => DAY.test(d) && !Number.isNaN(Date.parse(d)) && new Date(d).toISOString().startsWith(d);
const dayNo = (d: string) => Date.parse(d) / DAY_MS;
export type RangeProblem = { code: 'RANGE_MISSING' } | { code: 'RANGE_INVALID' } | { code: 'RANGE_TOO_LONG'; days: number };
/** Khoảng sai thì chặn trước khi đọc sổ; null = dùng được. */
export function reportRangeProblem(from: string, to: string): RangeProblem | null {
  if (!isDay(from) || !isDay(to)) return { code: 'RANGE_MISSING' };
  if (to < from) return { code: 'RANGE_INVALID' };
  const days = dayNo(to) - dayNo(from) + 1;
  return days > REPORT_MAX_DAYS ? { code: 'RANGE_TOO_LONG', days } : null;
}

export interface ItemGroup { code: string; name: string; parent: string | null }
/** Đường nhóm từ gốc xuống: "Sữa / Sữa bột". Mã không có trong danh mục thì hiện chính mã; cha trỏ vòng thì dừng. */
export function groupPath(code: string, groups: ReadonlyMap<string, ItemGroup>): string {
  const names: string[] = [], seen = new Set<string>();
  for (let at: string | null = code || null; at && !seen.has(at); at = groups.get(at)?.parent ?? null) { seen.add(at); names.unshift(groups.get(at)?.name || at); }
  return names.join(' / ');
}
/** Nhóm đã chọn và mọi nhóm con cháu: chọn cha lấy cả con. */
export function expandGroups(picked: Iterable<string>, groups: Iterable<ItemGroup>): string[] {
  const kids = new Map<string, string[]>(), out = new Set<string>(), todo = [...picked];
  for (const g of groups) if (g.parent) kids.set(g.parent, [...(kids.get(g.parent) ?? []), g.code]);
  while (todo.length) { const c = todo.pop()!; if (!out.has(c)) { out.add(c); todo.push(...(kids.get(c) ?? [])); } }
  return [...out];
}
export interface GroupNode { group: ItemGroup; depth: number; path: string }
/** Cây trải phẳng: cha rồi tới con, cùng cấp theo tên. Cha không còn trong danh mục thì nhóm con lên gốc. */
export function groupTree(groups: readonly ItemGroup[]): GroupNode[] {
  const by = new Map(groups.map((g) => [g.code, g])), out: GroupNode[] = [], seen = new Set<string>();
  const walk = (parent: string | null, depth: number) => {
    for (const g of groups.filter((x) => (x.parent && by.has(x.parent) ? x.parent : null) === parent).sort((a, b) => a.name.localeCompare(b.name, 'vi', { numeric: true }))) {
      if (seen.has(g.code)) continue;
      seen.add(g.code); out.push({ group: g, depth, path: groupPath(g.code, by) }); walk(g.code, depth + 1);
    }
  };
  walk(null, 0);
  return out;
}

export interface DaySales { date: string; qty: string; revenue: string }
export interface DayRow extends DaySales { /** Phần trăm doanh thu cả khoảng, 2 số lẻ. */ share: string }
/** Mỗi ngày trong khoảng một dòng, ngày không bán là 0; tỉ trọng tính trên doanh thu cả khoảng, doanh thu 0 thì tỉ trọng 0. */
export function dailyRows(days: readonly DaySales[], from: string, to: string): DayRow[] {
  const by = new Map(days.map((d) => [d.date, d])), all = Array.from({ length: dayNo(to) - dayNo(from) + 1 }, (_, i) => new Date((dayNo(from) + i) * DAY_MS).toISOString().slice(0, 10));
  const total = all.reduce((s, d) => s + toScaled(by.get(d)?.revenue ?? '0', SCALE.money), 0n);
  return all.map((date) => {
    const d = by.get(date), rev = toScaled(d?.revenue ?? '0', SCALE.money);
    return { date, qty: d?.qty ?? '0', revenue: d?.revenue ?? '0', share: total === 0n ? '0' : fromScaled(divRound(rev * 10_000n, total), 2) };
  });
}
