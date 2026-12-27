// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 10:02 PM Johnny Chu - Chu Hoàng Anh] P5-KSO — MODEL mốc khoá sổ của chi nhánh: hợp đồng API, kiểm ô nhập.
import type { KeyedCall } from '../http';

export interface BranchBook { branch: string; /** Giờ Việt Nam YYYY-MM-DDTHH:MM:SS; trống = không khoá. */ at: string; label: string; reason: string; by: string; changed_at: string | null }
export interface BookForm { at: string; reason: string }
export const bookCloseApi = (call: KeyedCall) => ({
  list: async (): Promise<BranchBook[]> => ((await call('kiot.book-close.list', {}, { timeoutMs: 10_000 })) as { items: BranchBook[] }).items,
  set: (branch: string, f: BookForm, key: string): Promise<BranchBook> => call('kiot.book-close.set', { branch, at: f.at, reason: f.reason.trim() }, { key, timeoutMs: 20_000 }) as Promise<BranchBook>,
});
/** Ô ngày giờ của trình duyệt bỏ phần giây khi giây bằng 0. */
export const normAt = (at: string): string => (at.length === 16 ? `${at}:00` : at);
