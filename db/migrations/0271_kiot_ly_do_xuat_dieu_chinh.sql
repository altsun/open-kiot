-- Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
-- [2026-12-27 02:18 PM Johnny Chu - Chu Hoàng Anh] L4-XUAT-DC — thêm lý do 'adjust_out' (phiếu xuất điều chỉnh) để sổ kho tách cột Xuất ĐC khỏi chênh lệch kiểm kê. Danh sách chép đủ từ 0270, thêm vào cuối.
ALTER TABLE kiot_stock_move DROP CONSTRAINT IF EXISTS kiot_stock_move_reason_check;
ALTER TABLE kiot_stock_move ADD CONSTRAINT kiot_stock_move_reason_check
  CHECK (reason IN ('sale', 'sale_void', 'sale_return', 'adjust', 'opening', 'transfer_out', 'transfer_in', 'transfer_return', 'transfer_unreceive', 'adjust_out'));
