-- Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
-- [2026-12-28 11:05 PM Johnny Chu - Chu Hoàng Anh] P-OFF-MAY-CHU — đơn gửi bù sau khi ca lúc bán đã chốt: ghi lại ca đó lúc nhận, để biên bản đã chốt không đổi mà vẫn đối chiếu được két. Trống = ca còn mở lúc nhận hoặc không có ca.
ALTER TABLE kiot_don_mat_mang ADD COLUMN IF NOT EXISTS late_ca_id bigint REFERENCES kiot_ca(id);
CREATE INDEX IF NOT EXISTS kiot_don_mat_mang_ca_da_chot ON kiot_don_mat_mang (tenant_id, late_ca_id) WHERE late_ca_id IS NOT NULL;
