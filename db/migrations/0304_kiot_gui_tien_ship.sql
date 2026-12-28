-- Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
-- [2026-12-28 02:20 AM Johnny Chu - Chu Hoàng Anh] L3-SHIP-KT — hàng đợi nhận thêm phiếu kế toán (manual_journal): chuyển tiền ship vừa thu sang tiền giữ hộ bên giao (NT-BH-111).
ALTER TABLE kiot_accounting_delivery DROP CONSTRAINT IF EXISTS kiot_accounting_delivery_doc_type_check;
ALTER TABLE kiot_accounting_delivery ADD CONSTRAINT kiot_accounting_delivery_doc_type_check CHECK (doc_type IN ('sale', 'sale_return', 'customer_payment', 'cash_transfer', 'transfer', 'stock_adjustment', 'manual_journal'));
