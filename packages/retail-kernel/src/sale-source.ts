// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer kernel
// [2026-12-27 01:40 PM Johnny Chu - Chu Hoàng Anh] L2-NB — nguồn bán (kênh) của đơn, thuần. Theo open-ketoan modules/pos/api/domain/channels.ts (NT-BH-031): 14 nguồn của POS cũ, mã không đổi, ngừng dùng thay cho xoá.
export type SaleSourceKind = 'online' | 'offline';
export interface SaleSource { code: string; name: string; kind: SaleSourceKind; sortOrder: number; active: boolean }

/** Đơn không chọn nguồn (và đơn có trước khi có nguồn bán). */
export const DEFAULT_SALE_SOURCE = 'GAN_SHOP';
const ONLINE = [['ZALO', 'Zalo'], ['WEBSITE', 'Website']] as const;
const SOCIAL = [['FACEBOOK_CT', 'Facebook CT'], ['FACEBOOK_CN', 'Facebook CN'], ['IG_TIKTOK_CT', 'IG-Tik Tok CT'], ['IG_TIKTOK_CN', 'IG-Tik Tok CN'],
  ['LIVESTREAM_CT', 'Livestream CT'], ['LIVESTREAM_CN', 'Livestream CN'], ['TMDT_SHOPEE', 'TMĐT-Shopee'], ['TMDT_LAZADA', 'TMĐT-Lazada']] as const;
const of = (kind: SaleSourceKind, xs: readonly (readonly [string, string])[]) => xs.map(([code, name]) => ({ code, name, kind }));
/** Danh sách sẵn có của cửa hàng chưa khai nguồn nào, đúng thứ tự POS cũ. */
export const SEED_SALE_SOURCES: readonly SaleSource[] = [
  ...of('offline', [['GAN_SHOP', 'Gần shop'], ['GIOI_THIEU', 'Giới thiệu'], ['HOTLINE', 'Hotline']]), ...of('online', ONLINE), ...of('offline', [['KHAC', 'Khác']]), ...of('online', SOCIAL),
].map((s, i) => ({ ...s, sortOrder: (i + 1) * 10, active: true }));

const fold = (s: string) => s.normalize('NFC').trim().toLowerCase().replace(/\s+/g, ' ');
export type SaleSourceMatch = { ok: true; source: SaleSource } | { ok: false; reason: 'unknown' | 'inactive'; message: string };

/** Trống / "tai_quay" ⇒ nguồn mặc định, kể cả khi đã ngừng (máy bán không chọn). Theo mã trước, rồi theo tên. */
export function matchSaleSource(list: readonly SaleSource[], input: string | undefined): SaleSourceMatch {
  const raw = (input ?? '').trim();
  if (raw === '' || raw === 'tai_quay') {
    const d = list.find((s) => s.code === DEFAULT_SALE_SOURCE) ?? list.find((s) => s.active);
    return d ? { ok: true, source: d } : { ok: false, reason: 'unknown', message: 'Cửa hàng chưa có nguồn bán nào đang dùng' };
  }
  const hit = list.find((s) => s.code === raw.toUpperCase()) ?? list.find((s) => fold(s.name) === fold(raw));
  if (!hit) return { ok: false, reason: 'unknown', message: `Không có nguồn bán "${raw}": tải lại màn bán để lấy danh sách mới` };
  if (!hit.active) return { ok: false, reason: 'inactive', message: `Nguồn bán "${hit.name}" đã ngừng dùng: chọn nguồn khác` };
  return { ok: true, source: hit };
}
