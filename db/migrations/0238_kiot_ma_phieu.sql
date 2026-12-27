-- Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
-- [2026-12-27 06:13 PM Johnny Chu - Chu Hoàng Anh] P5-MP — kiểu mã phiếu và bộ đếm của từng chi nhánh. Không có dòng, hoặc style = kiot, thì cấp số như cũ (HD-năm-số). Mỗi kiểu một bộ đếm: đổi qua lại không chạy lùi, không trùng.
--   sale_*, return_* = số vừa cấp gần nhất.
CREATE TABLE IF NOT EXISTS kiot_ma_phieu (
  tenant_id     bigint NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  chi_nhanh     text NOT NULL CHECK (chi_nhanh = '' OR chi_nhanh ~ '^[A-Z0-9_.-]{1,20}$'),
  style         text NOT NULL DEFAULT 'kiot' CHECK (style IN ('kiot', 'bt', 'htsoft')),
  shop_code     text NOT NULL CHECK (shop_code ~ '^[A-Z0-9]{1,5}$'),
  sale_bt       integer NOT NULL DEFAULT 9999 CHECK (sale_bt >= 9999),
  sale_htsoft   integer NOT NULL DEFAULT 0 CHECK (sale_htsoft >= 0),
  return_bt     integer NOT NULL DEFAULT 0 CHECK (return_bt >= 0),
  return_htsoft integer NOT NULL DEFAULT 0 CHECK (return_htsoft >= 0),
  updated_by    text NOT NULL,
  updated_at    timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, chi_nhanh),
  UNIQUE (tenant_id, shop_code)
);
ALTER TABLE kiot_ma_phieu ENABLE ROW LEVEL SECURITY;
ALTER TABLE kiot_ma_phieu FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON kiot_ma_phieu;
CREATE POLICY tenant_isolation ON kiot_ma_phieu USING (bizcity_tenant_visible(tenant_id)) WITH CHECK (bizcity_tenant_visible(tenant_id));
