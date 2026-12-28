-- Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
-- [2026-12-28 02:05 AM Johnny Chu - Chu Hoàng Anh] L3-DANH-MUC-BAN — nhóm hàng hiện ở màn bán của từng chi nhánh. Không có dòng hoặc danh sách rỗng thì hiện mọi nhóm.
CREATE TABLE IF NOT EXISTS kiot_nhom_hien (
  tenant_id  bigint NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  chi_nhanh  text NOT NULL CHECK (chi_nhanh = '' OR chi_nhanh ~ '^[A-Z0-9_.-]{1,20}$'),
  nhom       text[] NOT NULL DEFAULT '{}' CHECK (cardinality(nhom) <= 500),
  updated_by text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, chi_nhanh)
);
ALTER TABLE kiot_nhom_hien ENABLE ROW LEVEL SECURITY;
ALTER TABLE kiot_nhom_hien FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON kiot_nhom_hien;
CREATE POLICY tenant_isolation ON kiot_nhom_hien USING (bizcity_tenant_visible(tenant_id)) WITH CHECK (bizcity_tenant_visible(tenant_id));
