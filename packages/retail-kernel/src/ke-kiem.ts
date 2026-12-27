// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer kernel
// [2026-12-27 02:31 PM Johnny Chu - Chu Hoàng Anh] L4-KE — chuẩn hoá cấu hình kệ kiểm kho (thuần, không I/O). Nguồn: open-pos@104b3075 functions/ajax/class-tgs-pos-ajax-shelf-layout.php:55 clean_shelves.
export interface Shelf { name: string; skus: string[] }
export const MAX_SHELF_SKUS = 20_000;
const MAX_NAME = 60, MAX_SKU_BYTES = 64;
// số byte UTF-8, như strlen của PHP
const bytes = (s: string) => [...s].reduce((n, c) => n + (c.codePointAt(0)! < 0x80 ? 1 : c.codePointAt(0)! < 0x800 ? 2 : c.codePointAt(0)! < 0x10000 ? 3 : 4), 0);
// ký tự điều khiển, nửa cặp surrogate lẻ: jsonb của PostgreSQL không nhận
const sach = (s: string) => s.replace(/[\u0000-\u001f\u007f]|\p{Cs}/gu, '').trim();
// như wp_strip_all_tags: bỏ cả ruột script, style rồi mới bỏ thẻ
const boThe = (s: string) => s.replace(/<(script|style)[^>]*>[\s\S]*?<\/\1>/gi, '').replace(/<[^>]*>/g, '');

/** Tên kệ tối đa 60 ký tự, trống thì đặt "Kệ n"; mã trùng giữ lần đầu; mã trống, quá 64 byte thì bỏ; kệ không còn mã nào thì bỏ; tối đa 20.000 mã. */
export function cleanShelves(shelves: readonly { name?: string | undefined; skus?: readonly string[] | undefined }[]): Shelf[] {
  const out: Shelf[] = [], seen = new Set<string>();
  for (const sh of shelves) {
    const name = [...sach(boThe(sh.name ?? ''))].slice(0, MAX_NAME).join('') || `Kệ ${out.length + 1}`, skus: string[] = [];
    for (const raw of sh.skus ?? []) {
      const sku = sach(raw);
      if (!sku || bytes(sku) > MAX_SKU_BYTES || seen.has(sku) || seen.size >= MAX_SHELF_SKUS) continue;
      seen.add(sku); skus.push(sku);
    }
    if (skus.length) out.push({ name, skus });
  }
  return out;
}
export const shelfSkuCount = (shelves: readonly Shelf[]): number => shelves.reduce((n, s) => n + s.skus.length, 0);
