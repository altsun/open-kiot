-- Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
-- [2026-12-28 12:59 AM Johnny Chu - Chu Hoàng Anh] L2-BH10 — bản sao chỉ đọc phiếu bán lẻ kế toán lập (BH10, đã duyệt) ở Open Kế toán, để màn Đơn hàng xem được. Không phải đơn của quầy: không vào ca, két, báo cáo, tồn kho.
--   Theo open-pos@104b3075:includes/class-tgs-pos-ketoan-orders-rest.php. Nguồn: GET /api/v1/m/phieu-ban/docs (open-ketoan@e387cf7f4:modules/phieu-ban/api/actions/doc-list.ts).
CREATE TABLE IF NOT EXISTS kiot_ban_ke_toan (
  tenant_id    bigint NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  doc_id       text NOT NULL CHECK (doc_id ~ '^[0-9A-Za-z-]{1,64}$'),
  doc_no       text NOT NULL,
  doc_date     date NOT NULL,
  chi_nhanh    text NOT NULL,
  created_at   timestamptz NOT NULL,
  partner_code text NOT NULL DEFAULT '',
  partner_name text NOT NULL DEFAULT '',
  before_tax   numeric(18,2) NOT NULL,
  tax          numeric(18,2) NOT NULL,
  total        numeric(18,2) NOT NULL,
  paid         numeric(18,2) NOT NULL,
  -- [{method, amount}] và [{line_key, sku, name, unit, qty, unit_price, discount, gross, is_gift}]; tiền là chuỗi thập phân, giá và giảm đã gồm thuế
  payments     jsonb NOT NULL DEFAULT '[]' CHECK (jsonb_typeof(payments) = 'array'),
  lines        jsonb NOT NULL DEFAULT '[]' CHECK (jsonb_typeof(lines) = 'array'),
  channel      text NOT NULL DEFAULT '',
  note         text NOT NULL DEFAULT '',
  pulled_at    timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, doc_id),
  CONSTRAINT kiot_ban_ke_toan_da_thu CHECK (paid BETWEEN 0 AND total)
);
CREATE INDEX IF NOT EXISTS kiot_ban_ke_toan_ngay ON kiot_ban_ke_toan (tenant_id, chi_nhanh, doc_date DESC);
ALTER TABLE kiot_ban_ke_toan ENABLE ROW LEVEL SECURITY;
ALTER TABLE kiot_ban_ke_toan FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON kiot_ban_ke_toan;
CREATE POLICY tenant_isolation ON kiot_ban_ke_toan USING (bizcity_tenant_visible(tenant_id)) WITH CHECK (bizcity_tenant_visible(tenant_id));

-- Một dòng mỗi cửa hàng: lần hỏi gần nhất, lần đọc đủ 92 ngày gần nhất, lỗi của lần hỏi gần nhất.
CREATE TABLE IF NOT EXISTS kiot_ban_ke_toan_moc (
  tenant_id    bigint PRIMARY KEY REFERENCES tenants(id) ON DELETE CASCADE,
  -- địa chỉ và mã đơn vị ở đầu kia; đổi nơi nối thì đọc lại từ đầu
  remote       text NOT NULL,
  tried_at     timestamptz NOT NULL,
  ok_at        timestamptz,
  full_at      timestamptz,
  covered_from date,
  problem      text NOT NULL DEFAULT '' CHECK (problem IN ('', 'permission', 'missing', 'unreachable', 'bad_rows'))
);
ALTER TABLE kiot_ban_ke_toan_moc ENABLE ROW LEVEL SECURITY;
ALTER TABLE kiot_ban_ke_toan_moc FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON kiot_ban_ke_toan_moc;
CREATE POLICY tenant_isolation ON kiot_ban_ke_toan_moc USING (bizcity_tenant_visible(tenant_id)) WITH CHECK (bizcity_tenant_visible(tenant_id));
