-- Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
-- [2026-12-27 12:28 PM Johnny Chu - Chu Hoàng Anh] L4-TON — chỉ mục cho sổ kho và thẻ kho đọc chuyển động theo kho, mặt hàng, thời điểm. Không đổi dữ liệu.
CREATE INDEX IF NOT EXISTS kiot_stock_move_doc ON kiot_stock_move (tenant_id, kho, item_id, created_at);
