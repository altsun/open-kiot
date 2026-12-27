-- Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
-- [2026-12-27 01:50 PM Johnny Chu - Chu Hoàng Anh] L2-Z — mặt hàng có / không gửi lên thuế; dòng đơn chụp cờ này và phần đi bill Z lúc bán. Đơn có trước: gửi thuế, không có bill Z.
ALTER TABLE kiot_hang_ban ADD COLUMN IF NOT EXISTS gui_thue boolean NOT NULL DEFAULT true;
ALTER TABLE kiot_sale_line ADD COLUMN IF NOT EXISTS send_tax boolean NOT NULL DEFAULT true;
ALTER TABLE kiot_sale_line ADD COLUMN IF NOT EXISTS bill_z boolean NOT NULL DEFAULT false;
ALTER TABLE kiot_sale_line DROP CONSTRAINT IF EXISTS kiot_sale_line_bill_z;
ALTER TABLE kiot_sale_line ADD CONSTRAINT kiot_sale_line_bill_z CHECK (NOT bill_z OR (NOT send_tax AND gross = 0));

-- Dòng 0đ chuyển sang bill Z sau khi bán. Dòng đơn chỉ thêm nên không sửa tại chỗ; một chiều, mỗi dòng một lần.
CREATE TABLE IF NOT EXISTS kiot_sale_chuyen_z (
  tenant_id       bigint NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  sale_id         bigint NOT NULL REFERENCES kiot_sale(id),
  line_key        text NOT NULL,
  created_by      text NOT NULL,
  created_by_name text NOT NULL DEFAULT '',
  created_at      timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, sale_id, line_key)
);
DROP TRIGGER IF EXISTS kiot_sale_chuyen_z_chi_them ON kiot_sale_chuyen_z;
CREATE TRIGGER kiot_sale_chuyen_z_chi_them BEFORE UPDATE OR DELETE ON kiot_sale_chuyen_z FOR EACH ROW EXECUTE FUNCTION kiot_chi_them();

ALTER TABLE kiot_sale_chuyen_z ENABLE ROW LEVEL SECURITY;
ALTER TABLE kiot_sale_chuyen_z FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON kiot_sale_chuyen_z;
CREATE POLICY tenant_isolation ON kiot_sale_chuyen_z USING (bizcity_tenant_visible(tenant_id)) WITH CHECK (bizcity_tenant_visible(tenant_id));
