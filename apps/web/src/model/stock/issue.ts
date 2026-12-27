// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 04:49 PM Johnny Chu - Chu Hoàng Anh] L4-MAN-XDC — MODEL thuần: dòng Excel danh sách và chi tiết phiếu xuất điều chỉnh, lý do mặc định, câu lỗi vượt tồn. PORT open-pos@104b3075:react/src/features/khoTonXuat/khoRows.ts (adjListSheetRows, adjDetailSheetRows).
import type { ShellT } from '@bizcity/web-shell/i18n-core';
import { cashierError } from '../sale/errors';
import { showQty, sumQty, type Fmt } from '../sale/money';
import type { Issue, IssueRow } from './issue-api';
import type { Line } from './lines';
import { num, type Cell } from './sheet';

/** Xuất sử dụng nếu cửa hàng có, không thì lý do đầu danh sách. */
export const firstReason = (rs: readonly { code: string }[]): string => (rs.some((r) => r.code === 'XSD1') ? 'XSD1' : (rs[0]?.code ?? ''));
export const issueTotal = (d: Pick<Issue, 'lines'>): string => sumQty(d.lines.map((l) => l.unit_qty));
export const issueListSheet = (rows: readonly IssueRow[], when: (iso: string) => string, t: ShellT): Cell[][] => [
  ['st_no', 'st_doc_code', 'st_reason', 'st_status', 'st_lines', 'st_total_qty', 'st_created'].map((k) => t(k)),
  ...rows.map((r, i) => [num(String(i + 1)), r.issue_no, r.reason_label, r.status_label, num(String(r.total_items)), num(r.total_qty), when(r.created_at)]),
];
export const issueSheet = (d: Issue, t: ShellT): Cell[][] => [
  ['st_no', 'st_sku', 'st_name', 'st_sl', 'st_unit_short'].map((k) => t(k)),
  ...d.lines.map((l, i) => [num(String(i + 1)), l.sku, l.name, num(l.unit_qty), l.unit]),
  [t('st_lines_total', { n: d.lines.length }), '', '', num(issueTotal(d)), ''],
];
/** Vượt tồn thì nói đúng mã nào, còn bao nhiêu, xin bao nhiêu (ĐVT nhỏ nhất); lỗi khác theo câu chung. */
export function issueError(e: unknown, lines: readonly Line[], t: ShellT, f: Fmt): string {
  const d = ((e ?? {}) as { details?: { code?: string; item_id?: string; available?: string; need?: string } }).details;
  const l = d?.code === 'STOCK_INSUFFICIENT' ? lines.find((x) => x.item_id === d.item_id) : undefined;
  if (l) return t('st_over', { sku: l.sku, have: showQty(d!.available ?? '0', f), need: showQty(d!.need ?? '0', f), unit: l.units[0]!.unit });
  const x = cashierError(e, [], t, f);
  return [x.title, x.hint].filter(Boolean).join('. ');
}
