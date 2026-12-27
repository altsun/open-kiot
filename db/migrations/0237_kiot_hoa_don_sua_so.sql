-- Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
-- [2026-12-27 05:52 PM Johnny Chu - Chu Hoàng Anh] P5-HDDT-SS — việc của lượt chạy ngầm: phát hành, chỉ tra theo mã giao dịch, hay gắn một số đã lập ở nhà cung cấp. Một số hoá đơn chỉ thuộc một chứng từ.
ALTER TABLE kiot_einvoice ADD COLUMN IF NOT EXISTS task text NOT NULL DEFAULT 'issue' CHECK (task IN ('issue', 'lookup', 'attach'));
ALTER TABLE kiot_einvoice ADD COLUMN IF NOT EXISTS attach_no text NOT NULL DEFAULT '' CHECK (length(attach_no) <= 40);
CREATE UNIQUE INDEX IF NOT EXISTS kiot_einvoice_so_duy_nhat ON kiot_einvoice (tenant_id, invoice_no) WHERE invoice_no <> '';
