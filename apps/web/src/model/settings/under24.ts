// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 09:48 PM Johnny Chu - Chu Hoàng Anh] P5-HDDT-24 — MODEL danh sách mã hàng dưới 24 tháng: hợp đồng API, tách mã dán vào.
import { newId, type KeyedCall } from '../http';

export interface Under24Page { items: { sku: string; name: string }[]; total: number; page: number; size: number }
export const PER_PAGE = 50, ADD_MAX = 1000;
export const under24Api = (call: KeyedCall) => ({
  list: (q: string, page: number): Promise<Under24Page> => call('kiot.under24.list', { q: q.trim(), page, size: PER_PAGE }, { timeoutMs: 10_000 }) as Promise<Under24Page>,
  set: (add: string[], remove: string[]): Promise<{ added: number; removed: number }> => call('kiot.under24.set', { add, remove }, { key: newId(), timeoutMs: 20_000 }) as Promise<{ added: number; removed: number }>,
});
/** Mỗi dòng một mã, hoặc cách nhau bằng phẩy, chấm phẩy, tab; bỏ trống và bỏ trùng. */
export const readSkus = (text: string): string[] => [...new Set(text.split(/[\n\r\t,;]+/).map((x) => x.trim()).filter(Boolean))];
