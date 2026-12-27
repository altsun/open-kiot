-- Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
-- [2026-12-27 06:37 PM Johnny Chu - Chu Hoàng Anh] P5-KG — khung giờ được ra đơn của từng chi nhánh. Không có dòng thì dùng mặc định 06:30 tới 22:15.
CREATE TABLE IF NOT EXISTS kiot_khung_gio (
  tenant_id  bigint NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  chi_nhanh  text NOT NULL CHECK (chi_nhanh = '' OR chi_nhanh ~ '^[A-Z0-9_.-]{1,20}$'),
  open       text NOT NULL CHECK (open ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  close      text NOT NULL CHECK (close ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  updated_by text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, chi_nhanh)
);
ALTER TABLE kiot_khung_gio ENABLE ROW LEVEL SECURITY;
ALTER TABLE kiot_khung_gio FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON kiot_khung_gio;
CREATE POLICY tenant_isolation ON kiot_khung_gio USING (bizcity_tenant_visible(tenant_id)) WITH CHECK (bizcity_tenant_visible(tenant_id));
