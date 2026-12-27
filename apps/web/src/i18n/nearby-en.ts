// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 10:06 PM Johnny Chu - Chu Hoàng Anh] L4-TON-VUNG — English strings (same keys as nearby-vi.ts).
import type { nearbyVi } from './nearby-vi';

export const nearbyEn: Record<keyof typeof nearbyVi, string> = {
  near_title: 'Stock at shops in the same region',
  near_open: 'See stock of {sku} at shops in the same region',
  near_region: 'region {region}',
  near_failed: 'Could not load stock of other shops',
  near_none: 'This shop has no region yet, or its region has no other shop.',
  near_shop: 'Shop',
  near_qty: 'Stock ({unit})',
};
