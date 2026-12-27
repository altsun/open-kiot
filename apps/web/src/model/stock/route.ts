// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 04:22 PM Johnny Chu - Chu Hoàng Anh] L4-MAN-TON — vị trí của nhóm màn Kho trên URL: #/kho/ton, #/kho/so, #/kho/the?ma=<mã hàng>, #/kho/dc (xuất điều chỉnh), #/kho/ke (kệ kiểm kho), #/kho/han (hàng sắp hết hạn), #/kho/max và #/kho/max-moi (đăng ký tồn max). F5 về đúng chỗ.
export const STOCK_HASH = '#/kho';
export const isStockHash = (hash: string): boolean => /^#\/?kho(\/|\?|$)/.test(hash);
export const STOCK_TABS = ['ton', 'so', 'the', 'dc', 'ke', 'han', 'max', 'max-moi'] as const;
export type StockTab = (typeof STOCK_TABS)[number];
export const stockHash = (tab: StockTab, sku = ''): string => `${STOCK_HASH}/${tab}${sku ? `?${new URLSearchParams({ ma: sku })}` : ''}`;
export function stockOf(hash: string): { tab: StockTab; sku: string } {
  const [path = '', search = ''] = hash.replace(/^#\/?kho\/?/, '').split('?');
  return { tab: STOCK_TABS.find((x) => x === path) ?? 'ton', sku: new URLSearchParams(search).get('ma') ?? '' };
}
