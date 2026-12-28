-- Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
-- [2026-12-28 01:53 AM Johnny Chu - Chu Hoàng Anh] L3-BAN-CHUONG-TRINH — mỗi dòng khuyến mại của đơn chụp số bản và mã băm nội dung của chương trình lúc bán. Đơn cũ để trống, không đoán.
ALTER TABLE kiot_sale_khuyen_mai ADD COLUMN IF NOT EXISTS program_version int CHECK (program_version > 0);
ALTER TABLE kiot_sale_khuyen_mai ADD COLUMN IF NOT EXISTS program_hash text CHECK (program_hash ~ '^[0-9a-f]{64}$');
ALTER TABLE kiot_sale_khuyen_mai DROP CONSTRAINT IF EXISTS kiot_sale_khuyen_mai_ban;
ALTER TABLE kiot_sale_khuyen_mai ADD CONSTRAINT kiot_sale_khuyen_mai_ban CHECK ((program_version IS NULL) = (program_hash IS NULL));
