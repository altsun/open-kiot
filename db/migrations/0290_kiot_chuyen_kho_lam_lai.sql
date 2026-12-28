-- Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
-- [2026-12-28 02:17 AM Johnny Chu - Chu Hoàng Anh] L4-CHUYEN-LAI — phiếu đã xuất chưa nhận quay lại chờ duyệt; phiếu bị từ chối khôi phục. Mỗi lần xuất lại là một đợt mới:
--   chuyển động tồn, chứng từ Kế toán của đợt trước giữ nguyên, đợt sau mang mã riêng.
ALTER TABLE kiot_chuyen_kho ADD COLUMN IF NOT EXISTS dot integer NOT NULL DEFAULT 1 CHECK (dot > 0);

-- lần nhận đã bỏ của đợt trước phải còn khi phiếu về nháp rồi sửa dòng: gắn với phiếu, không gắn với dòng
ALTER TABLE kiot_chuyen_kho_nhan DROP CONSTRAINT IF EXISTS kiot_chuyen_kho_nhan_tenant_id_transfer_id_line_key_fkey;
ALTER TABLE kiot_chuyen_kho_nhan DROP CONSTRAINT IF EXISTS kiot_chuyen_kho_nhan_phieu;
ALTER TABLE kiot_chuyen_kho_nhan ADD CONSTRAINT kiot_chuyen_kho_nhan_phieu FOREIGN KEY (tenant_id, transfer_id) REFERENCES kiot_chuyen_kho (tenant_id, id) ON DELETE CASCADE;

CREATE OR REPLACE FUNCTION kiot_chuyen_kho_khoa() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  ve_nhap   boolean := TG_OP = 'UPDATE' AND OLD.status = 'shipped' AND NEW.status = 'draft' AND NEW.shipped_by IS NULL;
  khoi_phuc boolean := TG_OP = 'UPDATE' AND OLD.status = 'rejected' AND NEW.status = 'shipped';
BEGIN
  IF TG_OP = 'DELETE' THEN RAISE EXCEPTION 'kiot_chuyen_kho: không xoá phiếu chuyển kho' USING ERRCODE = 'restrict_violation'; END IF;
  IF (OLD.status IN ('rejected', 'cancelled') AND NOT khoi_phuc)
     OR NEW.dot <> OLD.dot + (CASE WHEN ve_nhap OR khoi_phuc THEN 1 ELSE 0 END)
     OR (NEW.id, NEW.tenant_id, NEW.transfer_ref, NEW.transfer_no, NEW.return_of, NEW.created_by, NEW.created_at) IS DISTINCT FROM (OLD.id, OLD.tenant_id, OLD.transfer_ref, OLD.transfer_no, OLD.return_of, OLD.created_by, OLD.created_at)
     OR (OLD.status <> 'draft' AND ((NEW.status = 'draft' AND NOT ve_nhap)
         OR (NEW.from_branch, NEW.from_kho, NEW.to_branch, NEW.to_kho, NEW.doc_date) IS DISTINCT FROM (OLD.from_branch, OLD.from_kho, OLD.to_branch, OLD.to_kho, OLD.doc_date)
         OR (NOT ve_nhap AND NOT khoi_phuc AND (NEW.shipped_by, NEW.shipped_at) IS DISTINCT FROM (OLD.shipped_by, OLD.shipped_at)))) THEN
    RAISE EXCEPTION 'kiot_chuyen_kho: phiếu đã xuất hoặc đã đóng, không sửa được' USING ERRCODE = 'restrict_violation';
  END IF;
  IF (ve_nhap OR khoi_phuc) AND EXISTS (SELECT 1 FROM kiot_chuyen_kho_nhan n WHERE n.tenant_id = OLD.tenant_id AND n.transfer_id = OLD.id AND n.cancelled_at IS NULL) THEN
    RAISE EXCEPTION 'kiot_chuyen_kho: còn lần nhận hiệu lực, chưa làm lại được' USING ERRCODE = 'restrict_violation';
  END IF;
  RETURN NEW;
END $$;
