// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 08:13 PM Johnny Chu - Chu Hoàng Anh] L4-BCB-2 — vị trí của nhóm màn Báo cáo trên URL: #/bao-cao/<báo cáo>?tu=&den=&loai=&q=&ht=&nhom=&trang=. Mở đơn rồi quay lại, hoặc F5, vẫn đúng khoảng đang xem.
import type { ReportRange } from './range';

export const REPORT_HASH = '#/bao-cao';
export const isReportHash = (hash: string): boolean => /^#\/?bao-cao(\/|\?|$)/.test(hash);
/** Tab ghim Chính sách bán hàng. */
export const POLICY_HASH = '#/chinh-sach';
export const isPolicyHash = (hash: string): boolean => /^#\/?chinh-sach(\/|\?|$)/.test(hash);
export const REPORTS = ['dong', 'phieu', 'thu', 'nhom', 'ngay', 'cs', 'cskh'] as const;
export type ReportId = (typeof REPORTS)[number];
export const KINDS = ['sale', 'return', 'all'] as const;
export type Kind = (typeof KINDS)[number];
export interface ReportQuery extends ReportRange { kind: Kind; q: string; method: string; groups: readonly string[]; page: number }

export const reportHash = (id: ReportId): string => `${REPORT_HASH}/${id}`;
/** Chỉ ghi vào URL phần khác mặc định, trừ khoảng ngày luôn ghi: mở lại hôm sau vẫn là khoảng cũ. */
export function queryHash(id: ReportId, x: ReportQuery): string {
  return `${reportHash(id)}?${new URLSearchParams({ tu: x.from, den: x.to, ...(x.kind !== 'sale' ? { loai: x.kind } : {}), ...(x.q ? { q: x.q } : {}), ...(x.method ? { ht: x.method } : {}), ...(x.groups.length ? { nhom: x.groups.join(',') } : {}), ...(x.page > 1 ? { trang: String(x.page) } : {}) })}`;
}
export function reportOf(hash: string, start: (id: ReportId) => ReportRange): { id: ReportId; query: ReportQuery } {
  const [path = '', search = ''] = hash.replace(/^#\/?bao-cao\/?/, '').split('?'), p = new URLSearchParams(search);
  const id = REPORTS.find((x) => x === path) ?? 'dong', page = Number(p.get('trang')), range = start(id);
  return { id, query: { from: p.get('tu') ?? range.from, to: p.get('den') ?? range.to, kind: KINDS.find((k) => k === p.get('loai')) ?? 'sale', q: p.get('q') ?? '', method: p.get('ht') ?? '', groups: (p.get('nhom') ?? '').split(',').filter(Boolean), page: Number.isInteger(page) && page > 0 ? page : 1 } };
}
