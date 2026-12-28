-- Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
-- [2026-12-28 01:24 AM Johnny Chu - Chu Hoàng Anh] L3-QUET-MAY-CHU — mặt hàng quy định không được bán (vật tư, tài sản), chỉ xuất điều chỉnh. Mặc định bán được; cửa hàng đánh dấu ở màn Thuế suất mặt hàng.
ALTER TABLE kiot_hang_ban ADD COLUMN IF NOT EXISTS khong_ban boolean NOT NULL DEFAULT false;
