-- Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
-- [2026-12-27 10:59 PM Johnny Chu - Chu Hoàng Anh] P5-GD-MAU — màu chủ đạo riêng của từng chi nhánh, thắng màu của giao diện; để trống là theo giao diện.
ALTER TABLE kiot_thong_tin_in ADD COLUMN IF NOT EXISTS accent text NOT NULL DEFAULT '' CHECK (accent ~ '^(#[0-9a-f]{6})?$');
