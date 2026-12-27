-- Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
-- [2026-12-27 03:02 PM Johnny Chu - Chu Hoàng Anh] L2-KSN — khách khai hoặc sửa tại quầy và ngày sinh. Danh mục đối tác của lõi không cho module khác ghi, nên phần quầy khai nằm ở đây.
--   base = giá trị của danh mục lúc quầy sửa từng trường: danh mục sửa lại sau đó thì giá trị danh mục thắng.
CREATE TABLE IF NOT EXISTS kiot_khach (
  tenant_id       bigint NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  code            text NOT NULL CHECK (code ~ '^[A-Za-z0-9_.-]{1,40}$' AND code <> 'KHACH-LE'),
  name            text NOT NULL DEFAULT '' CHECK (length(name) <= 200),
  phone           text NOT NULL DEFAULT '' CHECK (length(phone) <= 50),
  address         text NOT NULL DEFAULT '' CHECK (length(address) <= 500),
  tax_code        text NOT NULL DEFAULT '' CHECK (tax_code ~ '^(\d{10}|\d{12}|\d{13}|\d{10}-\d{3})?$'),
  email           text NOT NULL DEFAULT '' CHECK (length(email) <= 200),
  birthday        date,
  base            jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_by      text NOT NULL,
  updated_by      text NOT NULL,
  updated_by_name text NOT NULL DEFAULT '',
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, code)
);

ALTER TABLE kiot_khach ENABLE ROW LEVEL SECURITY;
ALTER TABLE kiot_khach FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON kiot_khach;
CREATE POLICY tenant_isolation ON kiot_khach USING (bizcity_tenant_visible(tenant_id)) WITH CHECK (bizcity_tenant_visible(tenant_id));
