-- Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
-- [2026-12-28 06:04 PM Johnny Chu - Chu Hoàng Anh] L1-TOI-THIEU — tổng đơn tối thiểu riêng của từng chi nhánh. Không có dòng thì theo mức chung của cửa hàng.
CREATE TABLE IF NOT EXISTS kiot_toi_thieu_chi_nhanh (
  tenant_id  bigint NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  chi_nhanh  text NOT NULL CHECK (chi_nhanh = '' OR chi_nhanh ~ '^[A-Z0-9_.-]{1,20}$'),
  muc        integer NOT NULL CHECK (muc BETWEEN 0 AND 1000000),
  updated_by text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, chi_nhanh)
);
ALTER TABLE kiot_toi_thieu_chi_nhanh ENABLE ROW LEVEL SECURITY;
ALTER TABLE kiot_toi_thieu_chi_nhanh FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON kiot_toi_thieu_chi_nhanh;
CREATE POLICY tenant_isolation ON kiot_toi_thieu_chi_nhanh USING (bizcity_tenant_visible(tenant_id)) WITH CHECK (bizcity_tenant_visible(tenant_id));
