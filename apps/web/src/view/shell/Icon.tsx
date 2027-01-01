// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2027-01-01 12:24 AM Johnny Chu - Chu Hoàng Anh] L1-GIAO-DIEN-2 — hình nét của mục menu (đường vẽ theo mockup đã duyệt); chỉ trang trí, trình đọc màn hình bỏ qua.
import type { IconName } from '../../model/menu';

const PATH: Record<IconName | 'menu', string> = {
  bars: 'M4 19V9m5 10V5m5 14v-7m5 7V8', box: 'M4 8l8-4 8 4v9l-8 4-8-4zM4 8l8 4 8-4M12 12v9', card: 'M3 7h18v11H3zM3 11h18M7 15h3', paper: 'M6 3h9l4 4v14H6zM9 12h7M9 16h7',
  tune: 'M4 7h10m4 0h2M4 17h2m4 0h10M14 5v4M8 15v4', order: 'M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6', back: 'M9 7L5 11l4 4M5 11h10a4 4 0 010 8h-3', person: 'M12 12a4 4 0 100-8 4 4 0 000 8zM4 21c0-4 4-6 8-6s8 2 8 6',
  clock: 'M12 7v5l3 2M12 21a9 9 0 100-18 9 9 0 000 18', swap: 'M4 8h14l-3-3M20 16H6l3 3', qr: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2v2M20 14v6h-6', shield: 'M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6zM9 12l2 2 4-4', menu: 'M4 7h16M4 12h16M4 17h16',
};
export const Icon = ({ name }: { name: keyof typeof PATH }) => <svg className="ks-icon" viewBox="0 0 24 24" aria-hidden="true"><path d={PATH[name]} /></svg>;
