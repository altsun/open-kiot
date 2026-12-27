-- Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
-- [2026-12-27 08:47 PM Johnny Chu - Chu Hoàng Anh] P5-HDDT-GK — nhật ký hoá đơn thêm bước gửi email; sổ giả lập nhớ các địa chỉ đã gửi để kiểm.
ALTER TABLE kiot_einvoice_log DROP CONSTRAINT IF EXISTS kiot_einvoice_log_step_check;
ALTER TABLE kiot_einvoice_log ADD CONSTRAINT kiot_einvoice_log_step_check CHECK (step IN ('request', 'lookup', 'issue', 'cqt', 'email'));
ALTER TABLE kiot_einvoice_gia_lap ADD COLUMN IF NOT EXISTS emails text[] NOT NULL DEFAULT '{}';
