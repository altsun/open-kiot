-- Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
-- [2026-12-27 08:01 PM Johnny Chu - Chu Hoàng Anh] P5-NQ — tạm mở quầy cho mọi người mà không mất danh sách. Dòng đang chờ nằm ở trạng thái lưu trữ nên các chỗ kiểm quyền cũ không phải đổi.
ALTER TABLE kiot_quay_nguoi ADD COLUMN IF NOT EXISTS cho_bat boolean NOT NULL DEFAULT false;
