// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 10:21 PM Johnny Chu - Chu Hoàng Anh] L1-MAT-MANG-1 — MODEL thuần: tìm hàng trong danh mục lưu trên máy, cùng thứ tự với máy chủ (apps/api/src/ban-hang/doc.ts findItems).
import { boDau } from '@open-kiot/retail-kernel';
import type { FoundItem } from '../sale/cart';

export interface CatalogIndex<T extends FoundItem = FoundItem> { items: { it: T; name: string; code: string }[]; byCode: Map<string, T[]> }

/** Một ô mã vạch có thể ghi nhiều mã cách nhau bằng "/". */
export function buildIndex<T extends FoundItem>(items: readonly T[]): CatalogIndex<T> {
  const byCode = new Map<string, T[]>();
  const put = (k: string, it: T) => { const l = byCode.get(k); if (!l) byCode.set(k, [it]); else if (!l.includes(it)) l.push(it); };
  const list = items.map((it) => {
    for (const b of it.barcodes) for (const c of b.split('/')) if (c) put(`v:${c}`, it);
    put(`m:${it.sku.toUpperCase()}`, it);
    return { it, name: boDau(it.name), code: it.sku.toUpperCase() };
  });
  return { items: list.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : a.it.item_id < b.it.item_id ? -1 : 1)), byCode };
}

/** Trùng mã vạch hoặc mã hàng, rồi mã bắt đầu bằng, rồi tên bắt đầu bằng từ đầu, rồi tên đủ mọi từ hoặc chuỗi nằm trong mã. */
export function searchLocal<T extends FoundItem>(x: CatalogIndex<T>, query: string, limit: number): T[] {
  const q = query.trim();
  if (!q) return [];
  const up = q.toUpperCase(), words = boDau(q).split(/\s+/).filter(Boolean);
  const exact = new Set([...(x.byCode.get(`v:${q}`) ?? []), ...(x.byCode.get(`m:${up}`) ?? [])]);
  const groups: T[][] = [[], [], [], []];
  for (const { it, name, code } of x.items) {
    if (exact.has(it)) groups[0]!.push(it);
    else if (code.startsWith(up)) groups[1]!.push(it);
    else if (words.every((w) => name.includes(w)) || code.includes(up) || it.barcodes.some((b) => b.toUpperCase().includes(up))) groups[name.startsWith(words[0]!) ? 2 : 3]!.push(it);
  }
  return groups.flat().slice(0, limit).map((it) => ({ ...it, exact: exact.has(it) }));
}
