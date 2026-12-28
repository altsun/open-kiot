-- Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
-- [2026-12-28 06:00 PM Johnny Chu - Chu Hoàng Anh] L3-CA-CHUYEN-TIEN — phiếu chuyển tiền rút két của quầy nào, trong ca nào (NT-BH-123). Két ở Kiot theo quầy, phiếu lại theo chi nhánh: không ghi quầy thì chi nhánh nhiều quầy không biết trừ két nào.
--   ca_id: ca đang mở của quầy lúc lập phiếu; lập khi chưa mở ca ⇒ trống, không ca nào trừ. Phiếu cũ để trống cả hai cột, không đoán.
ALTER TABLE kiot_quy_chuyen ADD COLUMN IF NOT EXISTS quay_id bigint REFERENCES kiot_quay(id);
ALTER TABLE kiot_quy_chuyen ADD COLUMN IF NOT EXISTS ca_id bigint REFERENCES kiot_ca(id);
CREATE INDEX IF NOT EXISTS kiot_quy_chuyen_ca ON kiot_quy_chuyen (tenant_id, ca_id) WHERE ca_id IS NOT NULL;

-- như 0251, thêm quầy và ca vào nội dung phải tăng version
CREATE OR REPLACE FUNCTION kiot_quy_chuyen_khoa() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE doi boolean;
BEGIN
  IF TG_OP = 'DELETE' THEN RAISE EXCEPTION 'kiot_quy_chuyen: không xoá phiếu chuyển tiền' USING ERRCODE = 'restrict_violation'; END IF;
  IF (NEW.id, NEW.tenant_id, NEW.transfer_ref, NEW.transfer_no, NEW.transfer_date, NEW.created_by, NEW.created_at)
     IS DISTINCT FROM (OLD.id, OLD.tenant_id, OLD.transfer_ref, OLD.transfer_no, OLD.transfer_date, OLD.created_by, OLD.created_at) THEN
    RAISE EXCEPTION 'kiot_quy_chuyen: không đổi mã, số, ngày, người lập' USING ERRCODE = 'restrict_violation';
  END IF;
  doi := (NEW.from_code, NEW.to_code, NEW.from_bank, NEW.to_bank, NEW.amount, NEW.shift, NEW.reason_code, NEW.recv_reason_code, NEW.description, NEW.quay_id, NEW.ca_id)
     IS DISTINCT FROM (OLD.from_code, OLD.to_code, OLD.from_bank, OLD.to_bank, OLD.amount, OLD.shift, OLD.reason_code, OLD.recv_reason_code, OLD.description, OLD.quay_id, OLD.ca_id);
  IF doi AND (OLD.confirmed_at IS NOT NULL OR NEW.version <> OLD.version + 1) THEN
    RAISE EXCEPTION 'kiot_quy_chuyen: phiếu đã xác nhận hoặc thiếu tăng version' USING ERRCODE = 'restrict_violation';
  END IF;
  RETURN NEW;
END $$;
