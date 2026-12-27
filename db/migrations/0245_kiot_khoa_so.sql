-- Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
-- [2026-12-27 09:59 PM Johnny Chu - Chu Hoàng Anh] P5-KSO — mốc khoá sổ của từng chi nhánh. closed_at trống = không khoá; dòng còn lại để biết ai bỏ mốc, vì sao.
CREATE TABLE IF NOT EXISTS kiot_khoa_so (
  tenant_id  bigint NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  chi_nhanh  text NOT NULL CHECK (chi_nhanh = '' OR chi_nhanh ~ '^[A-Z0-9_.-]{1,20}$'),
  closed_at  timestamptz,
  reason     text NOT NULL CHECK (length(reason) BETWEEN 3 AND 300),
  updated_by text NOT NULL,
  updated_by_name text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, chi_nhanh)
);
ALTER TABLE kiot_khoa_so ENABLE ROW LEVEL SECURITY;
ALTER TABLE kiot_khoa_so FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON kiot_khoa_so;
CREATE POLICY tenant_isolation ON kiot_khoa_so USING (bizcity_tenant_visible(tenant_id)) WITH CHECK (bizcity_tenant_visible(tenant_id));
