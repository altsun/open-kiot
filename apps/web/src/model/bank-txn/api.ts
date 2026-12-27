// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 10:14 PM Johnny Chu - Chu Hoàng Anh] L2-QR-GD — hợp đồng và luật thuần của màn Giao dịch thanh toán: cách hiện số tiền, trạng thái, phân trang, bảng Excel. Theo open-pos react/src/features/payments/transactions.ts. Tiền cộng bằng số nguyên đồng, không dùng số thực.
import type { ShellT } from '@bizcity/web-shell/i18n-core';
import type { KeyedCall } from '../http';

export const BANK_TXN_HASH = '#/giao-dich';
export const isBankTxnHash = (hash: string): boolean => /^#\/?giao-dich(\?|$)/.test(hash);
export interface BankTxn { id: string; number: string; time: string; amount: string; description: string; status: string; direction: string; customer: string; account: string; virtual_account: string; branch: string; terminal: string; method: string; detail_url: string }
export interface BankTxnPage { rows: BankTxn[]; total: number; page: number; size: number; gateway: string }
export interface TxnQuery { from: string; to: string; page: number; size: number }
export const bankTxnApi = (call: KeyedCall) => ({ list: (quay: string, q: TxnQuery): Promise<BankTxnPage> => call('kiot.bank-txn.list', { quay, ...q }, { timeoutMs: 15_000 }) });
export type BankTxnApi = ReturnType<typeof bankTxnApi>;

export const PAGE_SIZES = [10, 20, 50, 100] as const;
const dong = (raw: string): bigint | null => (/^-?\d+$/.test(raw.trim()) ? BigInt(raw.trim()) : null);
/** Số dương thì chấm nghìn; còn lại giữ nguyên chữ ngân hàng trả. */
export const amountText = (raw: string): string => { const n = dong(raw); return n === null || n <= 0n ? raw : n.toLocaleString('vi-VN'); };
export const pageTotal = (rows: readonly BankTxn[]): bigint => rows.reduce((t, r) => t + (dong(r.amount) ?? 0n), 0n);
/** "00" hoặc chữ báo thành công của ngân hàng là xong; mã khác hiện nguyên kèm chú thích. */
export function txnStatus(raw: string): 'ok' | 'error' | 'none' {
  const s = raw.trim().toUpperCase();
  return s === '' ? 'none' : ['00', 'SUCCESS', 'SUCCESSFUL', 'COMPLETED', 'PAID'].includes(s) ? 'ok' : 'error';
}
export const pageCount = (total: number, size: number): number => Math.max(1, Math.ceil(Math.max(0, total) / Math.max(1, size)));
/** Trang đầu, năm trang quanh trang đang xem, trang cuối (đếm từ 0); một trang thì ẩn. */
export function pageWindow(current: number, total: number, size: number): (number | 'gap')[] {
  const pages = pageCount(total, size);
  if (pages <= 1) return [];
  const end = Math.min(pages - 1, Math.max(0, current - 2) + 4), start = Math.max(0, end - 4), out: (number | 'gap')[] = [];
  if (start > 0) out.push(0);
  if (start > 1) out.push('gap');
  for (let p = start; p <= end; p++) out.push(p);
  if (end < pages - 2) out.push('gap');
  if (end < pages - 1) out.push(pages - 1);
  return out;
}

export const COLS = ['time', 'amount', 'number', 'customer', 'account', 'virtual_account', 'branch', 'terminal', 'method', 'description', 'status'] as const;
export const statusText = (raw: string, t: ShellT): string => (txnStatus(raw) === 'ok' ? t('bt_ok') : raw);
/** Dòng của tệp Excel: các dòng đang xem và dòng tổng. */
export const sheetRows = (rows: readonly BankTxn[], t: ShellT): string[][] => [
  ...rows.map((r, i) => [String(i + 1), ...COLS.map((k) => (k === 'amount' ? amountText(r.amount) : k === 'status' ? statusText(r.status, t) : r[k]))]),
  [String(rows.length), t('bt_total'), pageTotal(rows).toLocaleString('vi-VN'), ...Array<string>(9).fill('')],
];
