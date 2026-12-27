-- Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
-- [2026-12-27 02:31 PM Johnny Chu - Chu Hoàng Anh] L4-KE — cấu hình sắp xếp kệ kiểm kho của từng chi nhánh (open-pos tgs_pos_shelf_layout): thứ tự kệ, thứ tự mã trong kệ. Không có dòng = chưa cấu hình.
CREATE TABLE IF NOT EXISTS kiot_ke_kiem (
  tenant_id   bigint NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  chi_nhanh   text NOT NULL CHECK (chi_nhanh = '' OR chi_nhanh ~ '^[A-Z0-9_.-]{1,20}$'),
  shelves     jsonb NOT NULL CHECK (jsonb_typeof(shelves) = 'array' AND jsonb_array_length(shelves) > 0),
  sku_count   integer NOT NULL CHECK (sku_count BETWEEN 1 AND 20000),
  updated_by  text NOT NULL,
  updated_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, chi_nhanh)
);
ALTER TABLE kiot_ke_kiem ENABLE ROW LEVEL SECURITY;
ALTER TABLE kiot_ke_kiem FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON kiot_ke_kiem;
CREATE POLICY tenant_isolation ON kiot_ke_kiem USING (bizcity_tenant_visible(tenant_id)) WITH CHECK (bizcity_tenant_visible(tenant_id));
