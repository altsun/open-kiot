-- Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
-- [2026-12-27 05:34 PM Johnny Chu - Chu Hoàng Anh] P5-HDDT-DC — hoá đơn điều chỉnh giảm của phiếu trả hàng, dùng chung hàng chờ với hoá đơn bán: mỗi đơn một hoá đơn, mỗi phiếu trả một hoá đơn điều chỉnh. Tiền ghi số dương.
ALTER TABLE kiot_einvoice ADD COLUMN IF NOT EXISTS return_id bigint REFERENCES kiot_return(id);
ALTER TABLE kiot_einvoice DROP CONSTRAINT IF EXISTS kiot_einvoice_tenant_id_sale_id_key;
CREATE UNIQUE INDEX IF NOT EXISTS kiot_einvoice_don ON kiot_einvoice (tenant_id, sale_id) WHERE return_id IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS kiot_einvoice_tra ON kiot_einvoice (tenant_id, return_id) WHERE return_id IS NOT NULL;
