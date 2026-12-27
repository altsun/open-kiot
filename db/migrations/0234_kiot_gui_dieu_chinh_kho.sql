-- Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
-- [2026-12-27 04:43 PM Johnny Chu - Chu Hoàng Anh] P4-3XK — hàng đợi gửi Kế toán nhận thêm phiếu điều chỉnh tồn (xuất điều chỉnh, kiểm kê). Chỉ nới ràng buộc, không đổi dữ liệu.
ALTER TABLE kiot_accounting_delivery DROP CONSTRAINT IF EXISTS kiot_accounting_delivery_doc_type_check;
ALTER TABLE kiot_accounting_delivery ADD CONSTRAINT kiot_accounting_delivery_doc_type_check CHECK (doc_type IN ('sale', 'sale_return', 'customer_payment', 'cash_transfer', 'transfer', 'stock_adjustment'));
