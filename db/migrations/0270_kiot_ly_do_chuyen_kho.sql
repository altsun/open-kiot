-- Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
-- [2026-12-27 12:30 PM Johnny Chu - Chu Hoàng Anh] TICH-HOP — danh sách ĐỦ các lý do chuyển động kho. 0212 (huỷ đơn) và 0252 (chuyển kho) cùng dựng lại một ràng buộc;
--   trên CSDL mới 0252 chạy sau nên làm mất 'sale_void'. Từ nay thêm lý do mới thì viết migration số lớn hơn 0270, chép lại danh sách này và thêm vào cuối.
ALTER TABLE kiot_stock_move DROP CONSTRAINT IF EXISTS kiot_stock_move_reason_check;
ALTER TABLE kiot_stock_move ADD CONSTRAINT kiot_stock_move_reason_check
  CHECK (reason IN ('sale', 'sale_void', 'sale_return', 'adjust', 'opening', 'transfer_out', 'transfer_in', 'transfer_return', 'transfer_unreceive'));
