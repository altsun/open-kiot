-- Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
-- [2026-12-27 10:01 PM Johnny Chu - Chu Hoàng Anh] L4-KHO-R — mặt hàng nào được xuất điều chỉnh. Mặc định được; cửa hàng tắt ở màn Thuế suất mặt hàng.
ALTER TABLE kiot_hang_ban ADD COLUMN IF NOT EXISTS cho_xuat_dc boolean NOT NULL DEFAULT true;
