-- Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
-- [2026-12-27 07:47 PM Johnny Chu - Chu Hoàng Anh] P5-GD — giao diện máy bán của từng chi nhánh; để trống là mặc định.
ALTER TABLE kiot_thong_tin_in ADD COLUMN IF NOT EXISTS theme text NOT NULL DEFAULT '' CHECK (theme ~ '^[a-z_]{0,40}$');
