-- Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
-- [2026-12-27 03:37 PM Johnny Chu - Chu Hoàng Anh] L4-LO-CHON — lô người lập chọn cho dòng đề nghị điều chuyển và dòng phiếu chuyển kho (ADR-0012 §6). Trống = tự động, lấy hạn gần trước lúc xuất.
--   Khoá dòng sau khi xuất (0257) so cả dòng trừ ghi chú, nên hai cột này cũng đứng yên từ lúc xuất.
ALTER TABLE kiot_chuyen_kho_dong ADD COLUMN IF NOT EXISTS lot_no text NOT NULL DEFAULT '', ADD COLUMN IF NOT EXISTS exp_date date;
ALTER TABLE kiot_de_nghi_chuyen_dong ADD COLUMN IF NOT EXISTS lot_no text NOT NULL DEFAULT '', ADD COLUMN IF NOT EXISTS exp_date date;
ALTER TABLE kiot_chuyen_kho_dong DROP CONSTRAINT IF EXISTS kiot_chuyen_kho_dong_lo;
ALTER TABLE kiot_chuyen_kho_dong ADD CONSTRAINT kiot_chuyen_kho_dong_lo CHECK (length(lot_no) <= 64 AND (lot_no <> '' OR exp_date IS NULL));
ALTER TABLE kiot_de_nghi_chuyen_dong DROP CONSTRAINT IF EXISTS kiot_de_nghi_chuyen_dong_lo;
ALTER TABLE kiot_de_nghi_chuyen_dong ADD CONSTRAINT kiot_de_nghi_chuyen_dong_lo CHECK (length(lot_no) <= 64 AND (lot_no <> '' OR exp_date IS NULL));
