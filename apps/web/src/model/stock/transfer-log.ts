// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 06:51 PM Johnny Chu - Chu Hoàng Anh] L4-MAN-NKCK — MODEL nhật ký thay đổi và báo cáo chuyển kho: hợp đồng kiot.transfer.log / report, lọc, giá trị trước → sau, dòng Excel. PORT open-pos@104b3075:react/src/features/khoChuyen/khoChuyen.ts (logMatches, diffValues, reportSheetRows).
import type { ShellT } from '@bizcity/web-shell/i18n-core';
import type { KeyedCall } from '../http';
import { showQty, type Fmt } from '../sale/money';
import { at } from './api';
import { placeOf } from './flow';
import { num, type Cell } from './sheet';

export interface Change { k: string; sku: string; from: string; to: string }
export interface LogRow { transfer_ref: string; transfer_no: string; version: number; direction: 'in' | 'out'; at: string; by: string; by_name: string; event: string; tone: string; title: string; detail: string; reason: string; diff: Change[]; lines: { sku: string; name: string; unit: string; qty_base: string }[] }
export interface TransferLog { retention_days: number; rows: LogRow[] }
export type LogFilter = 'all' | 'out' | 'in' | 'alert';
export const LOG_FILTERS: readonly LogFilter[] = ['all', 'out', 'in', 'alert'];
/** Cần chú ý: từ chối, huỷ, sửa, nhận thiếu, bỏ nhận (tông đỏ và vàng). */
export const logMatches = (r: Pick<LogRow, 'direction' | 'tone'>, f: LogFilter): boolean => (f === 'alert' ? r.tone === 'red' || r.tone === 'amber' : f === 'all' || r.direction === f);
/** [trước, sau]: dòng thêm chưa có số trước, dòng bỏ về 0; chữ trống phải nhìn ra là trống. */
export function diffValues(d: Change, t: ShellT, f: Fmt): [string, string] {
  const say = (v: string) => (d.k === 'qty' || d.k === 'add' || d.k === 'remove' ? showQty(v, f) : v || t('nk_blank'));
  return [d.k === 'add' ? '—' : say(d.from), d.k === 'remove' ? t('nk_removed') : say(d.to)];
}

export interface ReportQuery { from: string; to: string; direction: 'all' | 'in' | 'out'; status: 'all' | 'pending' | 'approved' | 'rejected'; page: number }
export interface TransferReportRow { transfer_ref: string; transfer_no: string; request_no: string | null; doc_date: string; direction: 'in' | 'out'; partner_branch: string | null; partner_kho: string; item_id: string; sku: string; name: string; unit: string; qty_base: string; price: string; amount: string;
  lot_no?: string; exp_date?: string | null; doc_note: string; note: string; status: string; status_label: string; tone: string }
export interface TransferReport { from: string; to: string; total: number; page: number; pages: number; totals: { lines: number; qty: string; amount: string }; rows: TransferReportRow[] }
const READ = { timeoutMs: 20_000 };
export const transferLogApi = (call: KeyedCall) => ({
  log: (b: string | null): Promise<TransferLog> => call('kiot.transfer.log', { ...at(b), limit: 300 }, READ),
  report: (b: string | null, q: ReportQuery): Promise<TransferReport> => call('kiot.transfer.report', { ...at(b), ...q }, READ),
});
export const REPORT_COLS = ['st_no', 'ck_date', 'ck_ticket', 'bc_way', 'bc_partner', 'ck_sku', 'item', 'unit', 'ck_qty', 'bc_price', 'bc_amount', 'ck_request', 'dn_lot', 'ck_note', 'ct_status'] as const;
export const NUMBER_COLS: readonly string[] = ['ck_qty', 'bc_price', 'bc_amount'];
/** Một dòng báo cáo theo đúng thứ tự cột; số để nguyên dạng số để Excel cộng được. */
export const reportCells = (r: TransferReportRow, no: number, day: (iso: string) => string, t: ShellT): Cell[] => [num(String(no)), day(r.doc_date), r.transfer_no, t(`bc_way_${r.direction}`), placeOf(r.partner_branch, r.partner_kho), r.sku, r.name, r.unit, num(r.qty_base), num(r.price), num(r.amount),
  r.request_no ?? '—', [r.lot_no, r.exp_date ? day(r.exp_date) : ''].filter(Boolean).join(' / ') || '—', [r.doc_note, r.note].filter(Boolean).join(' · ') || '—', r.status_label];
export const reportSheet = (d: TransferReport, day: (iso: string) => string, t: ShellT): Cell[][] => [REPORT_COLS.map((k) => t(k)), ...d.rows.map((r, i) => reportCells(r, i + 1, day, t)), [num(String(d.totals.lines)), t('bc_total'), '', '', '', '', '', '', num(d.totals.qty), '', num(d.totals.amount), '', '', '', '']];
