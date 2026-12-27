-- Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
-- [2026-12-27 09:36 PM Johnny Chu - Chu Hoàng Anh] L4-DANH-MUC — hàng biến thể Nội bộ (bán 0đ ở mọi ĐVT, không lên hoá đơn) và ô Khai thuế của mặt hàng. Mặc định như trước: hàng thường, có khai thuế.
ALTER TABLE kiot_hang_ban ADD COLUMN IF NOT EXISTS noi_bo boolean NOT NULL DEFAULT false;
ALTER TABLE kiot_hang_ban ADD COLUMN IF NOT EXISTS khai_thue boolean NOT NULL DEFAULT true;
