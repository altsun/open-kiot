-- Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
-- [2026-12-28 02:37 AM Johnny Chu - Chu Hoàng Anh] L4-QUY-BAT — tắt bật sổ quỹ két từng chi nhánh (open-pos@104b3075 tgs_pos_cash_fund_enabled). Mặc định bật như trước. Tắt không xoá gì.
ALTER TABLE kiot_quy_so ADD COLUMN IF NOT EXISTS bat boolean NOT NULL DEFAULT true;
