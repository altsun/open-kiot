-- Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
-- [[2026-12-27 02:28 PM Johnny Chu - Chu Hoàng Anh] L2-KM3 Johnny Chu - Chu Hoàng Anh] L2-KM3 — combo giá cố định theo bộ: loại chương trình mới; mỗi dòng đơn chụp số lượng dùng theo chương trình và phần thuộc từng bộ (in bill, đếm hạn mức).
ALTER TABLE kiot_khuyen_mai DROP CONSTRAINT IF EXISTS kiot_khuyen_mai_kind_check;
ALTER TABLE kiot_khuyen_mai ADD CONSTRAINT kiot_khuyen_mai_kind_check
  CHECK (kind IN ('fixed_price', 'percent', 'mixed', 'buy_get', 'order_gift', 'cheapest_free', 'pool_combo', 'bundle_combo', 'voucher'));

ALTER TABLE kiot_sale_khuyen_mai ADD COLUMN IF NOT EXISTS qty_base numeric(18,4) NOT NULL DEFAULT 0 CHECK (qty_base >= 0);
ALTER TABLE kiot_sale_khuyen_mai ADD COLUMN IF NOT EXISTS bundles jsonb NOT NULL DEFAULT '[]' CHECK (jsonb_typeof(bundles) = 'array');
