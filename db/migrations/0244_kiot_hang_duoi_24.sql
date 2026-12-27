-- Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
-- [2026-12-27 09:48 PM Johnny Chu - Chu Hoàng Anh] P5-HDDT-24 — mã hàng dành cho trẻ dưới 24 tháng. Khai theo mã để dùng chung cho mọi chi nhánh, như bảng mã của hệ cũ.
CREATE TABLE IF NOT EXISTS kiot_hang_duoi_24 (
  tenant_id  bigint NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  sku        text NOT NULL CHECK (length(sku) BETWEEN 1 AND 100),
  created_by text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, sku)
);
ALTER TABLE kiot_hang_duoi_24 ENABLE ROW LEVEL SECURITY;
ALTER TABLE kiot_hang_duoi_24 FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON kiot_hang_duoi_24;
CREATE POLICY tenant_isolation ON kiot_hang_duoi_24 USING (bizcity_tenant_visible(tenant_id)) WITH CHECK (bizcity_tenant_visible(tenant_id));
