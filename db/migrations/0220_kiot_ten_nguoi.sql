-- Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
-- [2026-12-27 03:18 PM Johnny Chu - Chu Hoàng Anh] L2-DL — tên người mở / chốt ca và người lập phiếu trả, chụp lúc ghi như đơn bán. Bản ghi có trước để trống.
ALTER TABLE kiot_ca ADD COLUMN IF NOT EXISTS opened_by_name text NOT NULL DEFAULT '';
ALTER TABLE kiot_ca ADD COLUMN IF NOT EXISTS closed_by_name text NOT NULL DEFAULT '';
ALTER TABLE kiot_return ADD COLUMN IF NOT EXISTS created_by_name text NOT NULL DEFAULT '';
