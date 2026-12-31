-- Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
-- [2026-12-28 10:36 PM Johnny Chu - Chu Hoàng Anh] P-OFF-MAY-CHU — dải số phiếu cấp trước cho máy bán dùng lúc mất mạng (ADR-0007 bổ sung 28/12). Dải ghi người lập và ca lúc cấp: đơn gửi bù lấy hai thông tin này ở đây, không nhận từ máy bán.
CREATE TABLE IF NOT EXISTS kiot_dai_so (
  tenant_id    bigint NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  id           text NOT NULL CHECK (id ~ '^[0-9A-HJKMNP-TV-Z]{26}$'),
  quay_id      bigint NOT NULL,
  device       text NOT NULL CHECK (length(device) BETWEEN 1 AND 64),
  ca_id        bigint,
  cashier      text NOT NULL,
  cashier_name text NOT NULL DEFAULT '',
  nam          integer NOT NULL,
  issued_at    timestamptz NOT NULL DEFAULT now(),
  expires_at   timestamptz NOT NULL CHECK (expires_at > issued_at),
  PRIMARY KEY (tenant_id, id)
);
CREATE INDEX IF NOT EXISTS kiot_dai_so_quay ON kiot_dai_so (tenant_id, quay_id, issued_at DESC);
-- Mỗi số đang thuộc đúng một dải; số máy trả lại thì chuyển sang dải mới.
CREATE TABLE IF NOT EXISTS kiot_dai_so_ma (
  tenant_id bigint NOT NULL,
  code      text NOT NULL,
  dai_so    text NOT NULL,
  PRIMARY KEY (tenant_id, code),
  FOREIGN KEY (tenant_id, dai_so) REFERENCES kiot_dai_so (tenant_id, id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS kiot_dai_so_ma_dai ON kiot_dai_so_ma (tenant_id, dai_so);
ALTER TABLE kiot_dai_so ENABLE ROW LEVEL SECURITY;
ALTER TABLE kiot_dai_so FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON kiot_dai_so;
CREATE POLICY tenant_isolation ON kiot_dai_so USING (bizcity_tenant_visible(tenant_id)) WITH CHECK (bizcity_tenant_visible(tenant_id));
ALTER TABLE kiot_dai_so_ma ENABLE ROW LEVEL SECURITY;
ALTER TABLE kiot_dai_so_ma FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON kiot_dai_so_ma;
CREATE POLICY tenant_isolation ON kiot_dai_so_ma USING (bizcity_tenant_visible(tenant_id)) WITH CHECK (bizcity_tenant_visible(tenant_id));
DROP TRIGGER IF EXISTS kiot_dai_so_khong_sua ON kiot_dai_so;
CREATE TRIGGER kiot_dai_so_khong_sua BEFORE UPDATE ON kiot_dai_so FOR EACH ROW EXECUTE FUNCTION kiot_chi_them();
