-- Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
-- [2026-12-27 01:39 PM Johnny Chu - Chu Hoàng Anh] L4-NHAT-KY — sau khi xuất vẫn sửa được ghi chú dòng (open-pos save_notes); mặt hàng, số lượng thì không. Phiếu đã đóng không sửa gì.
CREATE OR REPLACE FUNCTION kiot_chuyen_kho_dong_khoa() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE st text := (SELECT status FROM kiot_chuyen_kho WHERE tenant_id = coalesce(NEW.tenant_id, OLD.tenant_id) AND id = coalesce(NEW.transfer_id, OLD.transfer_id));
BEGIN
  IF TG_OP = 'UPDATE' AND st NOT IN ('rejected', 'cancelled') AND to_jsonb(NEW) - 'note' = to_jsonb(OLD) - 'note' THEN RETURN NEW; END IF;
  IF st <> 'draft' THEN RAISE EXCEPTION 'kiot_chuyen_kho_dong: chỉ sửa dòng của phiếu nháp' USING ERRCODE = 'restrict_violation'; END IF;
  RETURN coalesce(NEW, OLD);
END $$;
