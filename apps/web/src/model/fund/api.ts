// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 03:00 PM Johnny Chu - Chu Hoàng Anh] L1-QUY — hợp đồng sổ quỹ két của chi nhánh: kiot.quy.so / ghi / xoa / cai-dat / xuat.
import type { KeyedCall } from '../http';
import type { FundRange } from './rules';

export interface FundEntry { entry_ref: string; entry_code: string; entry_type: string; type_label: string; direction: string; amount: string; entry_date: string; note: string; created_by: string }
export interface FundRow { date: string; opening: string; cash_sale: string; manual_in: string; cash_refund: string; deposit: string; manual_out: string; closing: string }
export interface FundSettings { open_date: string; alert_amount: string; alert_days: number }
export interface Fund {
  chi_nhanh: string; from: string; to: string; today: string; open_date: string; balance: string; opening_balance: string; before_open: boolean;
  status: { code: string; label: string; note: string; tone: string; days?: number }; settings: FundSettings;
  entry_types: { key: string; label: string; direction: string; hint: string }[];
  summary: { cash_sale_today: string; cash_sale: string; cash_refund: string; deposit: string; manual_in: string; manual_out: string; company_float: string };
  rows: FundRow[]; entries: FundEntry[]; entries_before: FundEntry[];
  vouchers: { transfer_ref: string; code: string; amount: string; date: string; confirmed: boolean; note: string }[];
}
export interface NewEntry { entry_type: string; amount: string; entry_date: string; note: string }

const READ = { timeoutMs: 15_000 };
/** `chi_nhanh` chỉ gửi khi đã chọn: cửa hàng một chi nhánh thì máy chủ tự biết. */
const at = (branch: string | null) => (branch === null ? {} : { chi_nhanh: branch });

export const fundApi = (call: KeyedCall) => ({
  book: (branch: string | null, r: Partial<FundRange>): Promise<Fund> => call('kiot.quy.so', { ...at(branch), ...(r.from ? { from: r.from } : {}), ...(r.to ? { to: r.to } : {}) }, READ),
  add: (branch: string, e: NewEntry, key: string): Promise<FundEntry> => call('kiot.quy.ghi', { chi_nhanh: branch, ...e }, { key, timeoutMs: 20_000 }),
  remove: (entry_ref: string, key: string): Promise<unknown> => call('kiot.quy.xoa', { entry_ref }, { key, timeoutMs: 20_000 }),
  settings: (branch: string, s: FundSettings, key: string): Promise<unknown> => call('kiot.quy.cai-dat', { chi_nhanh: branch, ...s }, { key, timeoutMs: 20_000 }),
  turn: (branch: string, on: boolean, key: string): Promise<unknown> => call('kiot.quy.bat-tat', { chi_nhanh: branch, on }, { key, timeoutMs: 20_000 }),
  file: (branch: string, r: FundRange): Promise<{ filename: string; content_type: string; content: string }> => call('kiot.quy.xuat', { chi_nhanh: branch, from: r.from, to: r.to }, READ),
});
export type FundApi = ReturnType<typeof fundApi>;
