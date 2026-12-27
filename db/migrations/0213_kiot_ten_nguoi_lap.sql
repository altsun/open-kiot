-- Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
-- [2026-12-27 12:17 PM Johnny Chu - Chu Hoàng Anh] L2-DS — tên người lập đơn, chụp lúc bán như open-ketoan mod_pos.orders.cashier_name: đổi tên tài khoản sau này không đổi bill và danh sách cũ. Đơn cũ để trống.
ALTER TABLE kiot_sale ADD COLUMN IF NOT EXISTS created_by_name text NOT NULL DEFAULT '' CHECK (length(created_by_name) <= 200);
