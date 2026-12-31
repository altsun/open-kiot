-- Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
-- [2026-12-28 10:51 PM Johnny Chu - Chu Hoàng Anh] P-OFF-MAY-CHU — đơn lập lúc mất mạng gửi bù về (ADR-0007 bổ sung 28/12).
-- Khoá ý định: đơn có mạng và đơn gửi bù dùng chung một khoá, một khoá chỉ có một đơn. Đơn cũ để trống.
ALTER TABLE kiot_sale ADD COLUMN IF NOT EXISTS intent_key text CHECK (length(intent_key) BETWEEN 8 AND 128);
CREATE UNIQUE INDEX IF NOT EXISTS kiot_sale_y_dinh ON kiot_sale (tenant_id, intent_key) WHERE intent_key IS NOT NULL;
-- [2026-12-30 05:58 PM Johnny Chu - Chu Hoàng Anh] P-OFF-SUA — MM-5: số trên phiếu khách cầm, chỉ ghi khi khác sale_no (mã tạm DP…, số trong dải mà đơn đã ghi bằng đường có mạng). Trống = phiếu in đúng số đơn.
ALTER TABLE kiot_sale ADD COLUMN IF NOT EXISTS printed_no text CHECK (length(printed_no) BETWEEN 1 AND 40 AND printed_no <> sale_no);
CREATE INDEX IF NOT EXISTS kiot_sale_so_in ON kiot_sale (tenant_id, printed_no) WHERE printed_no IS NOT NULL;
CREATE TABLE IF NOT EXISTS kiot_don_mat_mang (
  tenant_id         bigint NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  sale_id           bigint NOT NULL REFERENCES kiot_sale(id) ON DELETE CASCADE,
  body_hash         text NOT NULL,
  dai_so            text NOT NULL,
  seq               bigint NOT NULL CHECK (seq >= 0),
  bundle_version    text NOT NULL,
  created_at        timestamptz NOT NULL,
  sent_at           timestamptz NOT NULL,
  received_at       timestamptz NOT NULL DEFAULT now(),
  sent_by           text NOT NULL,
  sent_by_name      text NOT NULL DEFAULT '',
  seller_unverified boolean NOT NULL DEFAULT false,
  recomputed_total  numeric(18,2),
  reasons           jsonb NOT NULL DEFAULT '[]'::jsonb,
  review_status     text NOT NULL DEFAULT '' CHECK (review_status IN ('', 'pending', 'approved')),
  -- nội dung sự kiện "đơn đã xác nhận" giữ lại tới lúc duyệt
  event             jsonb NOT NULL,
  decided_by        text,
  decided_by_name   text NOT NULL DEFAULT '',
  decided_at        timestamptz,
  note              text NOT NULL DEFAULT '',
  PRIMARY KEY (tenant_id, sale_id),
  CHECK ((review_status = '') = (reasons = '[]'::jsonb)),
  CHECK ((review_status = 'approved') = (decided_at IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS kiot_don_mat_mang_cho ON kiot_don_mat_mang (tenant_id, received_at) WHERE review_status = 'pending';
ALTER TABLE kiot_don_mat_mang ENABLE ROW LEVEL SECURITY;
ALTER TABLE kiot_don_mat_mang FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON kiot_don_mat_mang;
CREATE POLICY tenant_isolation ON kiot_don_mat_mang USING (bizcity_tenant_visible(tenant_id)) WITH CHECK (bizcity_tenant_visible(tenant_id));
