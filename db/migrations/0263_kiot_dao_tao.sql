-- Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
-- [2026-12-27 09:52 PM Johnny Chu - Chu Hoàng Anh] L4-DAO-TAO — bài đào tạo nhân viên của cửa hàng. tabs = chủ đề → bài học (video, mô tả, câu hỏi thường gặp, tài liệu), khuôn kiểm ở action kiot.training.save.
CREATE TABLE IF NOT EXISTS kiot_dao_tao (
  tenant_id   bigint NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  code        text NOT NULL CHECK (code ~ '^[A-Za-z0-9_.-]{1,40}$'),
  title       text NOT NULL CHECK (length(btrim(title)) BETWEEN 1 AND 200),
  type        text NOT NULL DEFAULT '' CHECK (length(type) <= 100),
  sort_order  integer NOT NULL DEFAULT 100 CHECK (sort_order BETWEEN 0 AND 100000),
  active      boolean NOT NULL DEFAULT true,
  tabs        jsonb NOT NULL CHECK (jsonb_typeof(tabs) = 'array'),
  created_by  text NOT NULL,
  updated_by  text NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, code)
);
ALTER TABLE kiot_dao_tao ENABLE ROW LEVEL SECURITY;
ALTER TABLE kiot_dao_tao FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON kiot_dao_tao;
CREATE POLICY tenant_isolation ON kiot_dao_tao USING (bizcity_tenant_visible(tenant_id)) WITH CHECK (bizcity_tenant_visible(tenant_id));
