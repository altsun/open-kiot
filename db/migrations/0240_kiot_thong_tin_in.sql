-- Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
-- [2026-12-27 07:31 PM Johnny Chu - Chu Hoàng Anh] P5-TC — thông tin cửa hàng in trên phiếu. chi_nhanh '*' là dòng chung của cửa hàng; dòng của chi nhánh để trống ô nào thì lấy ô đó ở dòng chung.
CREATE TABLE IF NOT EXISTS kiot_thong_tin_in (
  tenant_id  bigint NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  chi_nhanh  text NOT NULL CHECK (chi_nhanh IN ('', '*') OR chi_nhanh ~ '^[A-Z0-9_.-]{1,20}$'),
  name       text NOT NULL DEFAULT '' CHECK (length(name) <= 200),
  phone      text NOT NULL DEFAULT '' CHECK (length(phone) <= 50),
  address    text NOT NULL DEFAULT '' CHECK (length(address) <= 300),
  hours      text NOT NULL DEFAULT '' CHECK (length(hours) <= 100),
  website    text NOT NULL DEFAULT '' CHECK (length(website) <= 200),
  logo       text NOT NULL DEFAULT '' CHECK (length(logo) <= 500 AND (logo = '' OR logo ~ '^https://')),
  updated_by text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, chi_nhanh)
);
ALTER TABLE kiot_thong_tin_in ENABLE ROW LEVEL SECURITY;
ALTER TABLE kiot_thong_tin_in FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON kiot_thong_tin_in;
CREATE POLICY tenant_isolation ON kiot_thong_tin_in USING (bizcity_tenant_visible(tenant_id)) WITH CHECK (bizcity_tenant_visible(tenant_id));
