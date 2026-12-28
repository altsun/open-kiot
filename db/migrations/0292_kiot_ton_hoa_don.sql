-- Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
-- [2026-12-28 06:38 PM Johnny Chu - Chu Hoàng Anh] L4-TON-Z — tồn có hoá đơn và phần không hoá đơn (Z) lấy từ Kế toán, để quầy hiện "4 (+6 Z)" và không bán quá phần có hoá đơn (open-ketoan NT-BH-122). Mặc định tắt.
CREATE TABLE IF NOT EXISTS kiot_ton_hoa_don_bat (
  tenant_id       bigint NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  chi_nhanh       text NOT NULL,
  bat             boolean NOT NULL DEFAULT false,
  updated_by      text NOT NULL,
  updated_by_name text NOT NULL DEFAULT '',
  updated_at      timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, chi_nhanh)
);
-- Lần hỏi Kế toán gần nhất của từng kho. loi khác rỗng: chưa lấy được số, quầy không hiện và không chặn khi số cũ hết hạn.
CREATE TABLE IF NOT EXISTS kiot_ton_hoa_don_lan (
  tenant_id bigint NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  kho       text NOT NULL,
  hoi_luc   timestamptz NOT NULL,
  so_ma     integer NOT NULL DEFAULT 0 CHECK (so_ma >= 0),
  chua_ro   integer NOT NULL DEFAULT 0 CHECK (chua_ro >= 0),
  loi       text NOT NULL DEFAULT '' CHECK (length(loi) <= 300),
  PRIMARY KEY (tenant_id, kho)
);
CREATE TABLE IF NOT EXISTS kiot_ton_hoa_don (
  tenant_id bigint NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  kho       text NOT NULL,
  item_id   text NOT NULL,
  tong      numeric(18,4) NOT NULL,
  z         numeric(18,4) NOT NULL CHECK (z >= 0),
  -- tồn Kiot (bỏ phần Kế toán chưa ghi) trừ tồn tổng của Kế toán, lúc lấy số
  lech      numeric(18,4) NOT NULL,
  -- tổng chuyển động của dòng không lên hoá đơn ở Kiot mà Kế toán đã ghi, lúc lấy số
  z_da_ghi  numeric(18,4) NOT NULL,
  hoi_luc   timestamptz NOT NULL,
  PRIMARY KEY (tenant_id, kho, item_id)
);
CREATE INDEX IF NOT EXISTS kiot_sale_line_z ON kiot_sale_line (tenant_id, item_id) WHERE NOT send_tax;
CREATE INDEX IF NOT EXISTS kiot_accounting_delivery_chot ON kiot_accounting_delivery (tenant_id, settled_at);

ALTER TABLE kiot_ton_hoa_don_bat ENABLE ROW LEVEL SECURITY;
ALTER TABLE kiot_ton_hoa_don_bat FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON kiot_ton_hoa_don_bat;
CREATE POLICY tenant_isolation ON kiot_ton_hoa_don_bat USING (bizcity_tenant_visible(tenant_id)) WITH CHECK (bizcity_tenant_visible(tenant_id));
ALTER TABLE kiot_ton_hoa_don_lan ENABLE ROW LEVEL SECURITY;
ALTER TABLE kiot_ton_hoa_don_lan FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON kiot_ton_hoa_don_lan;
CREATE POLICY tenant_isolation ON kiot_ton_hoa_don_lan USING (bizcity_tenant_visible(tenant_id)) WITH CHECK (bizcity_tenant_visible(tenant_id));
ALTER TABLE kiot_ton_hoa_don ENABLE ROW LEVEL SECURITY;
ALTER TABLE kiot_ton_hoa_don FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON kiot_ton_hoa_don;
CREATE POLICY tenant_isolation ON kiot_ton_hoa_don USING (bizcity_tenant_visible(tenant_id)) WITH CHECK (bizcity_tenant_visible(tenant_id));
