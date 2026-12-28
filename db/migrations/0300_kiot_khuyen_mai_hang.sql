-- Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
-- [2026-12-28 01:41 AM Johnny Chu - Chu Hoàng Anh] L3-VIP-HANG — loại chương trình ưu đãi theo hạng thành viên (POS loại 7).
ALTER TABLE kiot_khuyen_mai DROP CONSTRAINT IF EXISTS kiot_khuyen_mai_kind_check;
ALTER TABLE kiot_khuyen_mai ADD CONSTRAINT kiot_khuyen_mai_kind_check
  CHECK (kind IN ('fixed_price', 'percent', 'mixed', 'buy_get', 'order_gift', 'cheapest_free', 'pool_combo', 'bundle_combo', 'member_tier', 'voucher'));
