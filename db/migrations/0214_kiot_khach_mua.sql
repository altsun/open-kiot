-- Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
-- [2026-12-27 12:51 PM Johnny Chu - Chu Hoàng Anh] L2-KH — chỉ mục cho thẻ khách: gom đơn theo khách (số đơn, lần mua gần nhất) và lịch sử mua của một khách, mới nhất trước. Khách lẻ không tra nên không vào chỉ mục.
CREATE INDEX IF NOT EXISTS kiot_sale_khach ON kiot_sale (tenant_id, partner_code, id DESC) WHERE partner_code <> 'KHACH-LE';
