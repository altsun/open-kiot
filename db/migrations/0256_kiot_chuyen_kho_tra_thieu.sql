-- Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
-- [2026-12-27 01:16 PM Johnny Chu - Chu Hoàng Anh] L4-TRA-THIEU — phiếu trả nối phiếu gốc (return_of); biên bản chênh lệch là lần xử lý có nguyên nhân (cause) trong kiot_chuyen_kho_nhan, nên mọi chỗ tính "còn trên đường" vẫn đúng.
--   Không thêm lý do chuyển động kho: hàng về kho gửi dùng transfer_return, phần mất dùng transfer_in rồi adjust.
ALTER TABLE kiot_chuyen_kho ADD COLUMN IF NOT EXISTS return_of text;
ALTER TABLE kiot_chuyen_kho DROP CONSTRAINT IF EXISTS kiot_chuyen_kho_tra;
ALTER TABLE kiot_chuyen_kho ADD CONSTRAINT kiot_chuyen_kho_tra FOREIGN KEY (tenant_id, return_of) REFERENCES kiot_chuyen_kho (tenant_id, transfer_ref);
ALTER TABLE kiot_chuyen_kho DROP CONSTRAINT IF EXISTS kiot_chuyen_kho_tra_khac;
ALTER TABLE kiot_chuyen_kho ADD CONSTRAINT kiot_chuyen_kho_tra_khac CHECK (return_of IS NULL OR return_of <> transfer_ref);
CREATE INDEX IF NOT EXISTS kiot_chuyen_kho_tra_idx ON kiot_chuyen_kho (tenant_id, return_of) WHERE return_of IS NOT NULL;

ALTER TABLE kiot_chuyen_kho_nhan ADD COLUMN IF NOT EXISTS cause text NOT NULL DEFAULT '';
ALTER TABLE kiot_chuyen_kho_nhan DROP CONSTRAINT IF EXISTS kiot_chuyen_kho_nhan_cause;
ALTER TABLE kiot_chuyen_kho_nhan ADD CONSTRAINT kiot_chuyen_kho_nhan_cause CHECK (cause IN ('', 'sender_short', 'returned', 'transit_loss', 'liable', 'norm_loss') AND (cause = '' OR length(note) >= 5));

CREATE OR REPLACE FUNCTION kiot_chuyen_kho_khoa() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN RAISE EXCEPTION 'kiot_chuyen_kho: không xoá phiếu chuyển kho' USING ERRCODE = 'restrict_violation'; END IF;
  IF OLD.status IN ('rejected', 'cancelled')
     OR (NEW.id, NEW.tenant_id, NEW.transfer_ref, NEW.transfer_no, NEW.return_of, NEW.created_by, NEW.created_at) IS DISTINCT FROM (OLD.id, OLD.tenant_id, OLD.transfer_ref, OLD.transfer_no, OLD.return_of, OLD.created_by, OLD.created_at)
     OR (OLD.status <> 'draft' AND (NEW.status = 'draft' OR (NEW.from_branch, NEW.from_kho, NEW.to_branch, NEW.to_kho, NEW.doc_date, NEW.shipped_by, NEW.shipped_at)
         IS DISTINCT FROM (OLD.from_branch, OLD.from_kho, OLD.to_branch, OLD.to_kho, OLD.doc_date, OLD.shipped_by, OLD.shipped_at))) THEN
    RAISE EXCEPTION 'kiot_chuyen_kho: phiếu đã xuất hoặc đã đóng, không sửa được' USING ERRCODE = 'restrict_violation';
  END IF;
  RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION kiot_chuyen_kho_nhan_khoa() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' OR OLD.cancelled_at IS NOT NULL
     OR (NEW.tenant_id, NEW.transfer_id, NEW.n, NEW.line_key, NEW.qty_base, NEW.note, NEW.cause, NEW.received_by, NEW.received_at)
        IS DISTINCT FROM (OLD.tenant_id, OLD.transfer_id, OLD.n, OLD.line_key, OLD.qty_base, OLD.note, OLD.cause, OLD.received_by, OLD.received_at) THEN
    RAISE EXCEPTION 'kiot_chuyen_kho_nhan: lần nhận chỉ thêm, chỉ bỏ một lần' USING ERRCODE = 'restrict_violation';
  END IF;
  RETURN NEW;
END $$;
