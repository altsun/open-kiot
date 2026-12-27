// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 08:13 PM Johnny Chu - Chu Hoàng Anh] L4-BCB-2 — MODEL thuần: khoảng ngày mặc định và nút chọn nhanh của báo cáo. PORT open-pos@104b3075:react/src/features/reports/salesFacts.ts#quickRange.

export interface ReportRange { from: string; to: string }
export const QUICK_RANGES = ['today', '7d', 'this_month', 'last_month'] as const;
export type QuickRange = (typeof QUICK_RANGES)[number];
const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);
/** Hôm nay; 7 ngày tính cả hôm nay; đầu tháng này tới hôm nay; trọn tháng trước. */
export function quickRange(k: QuickRange, today: string): ReportRange {
  const y = Number(today.slice(0, 4)), m = Number(today.slice(5, 7)) - 1;
  if (k === 'today') return { from: today, to: today };
  if (k === '7d') return { from: iso(Date.parse(today) - 6 * 86_400_000), to: today };
  return k === 'this_month' ? { from: iso(Date.UTC(y, m, 1)), to: today } : { from: iso(Date.UTC(y, m - 1, 1)), to: iso(Date.UTC(y, m, 0)) };
}
