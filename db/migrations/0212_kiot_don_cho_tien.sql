-- Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
-- [2026-12-27 12:00 PM Johnny Chu - Chu Hoàng Anh] L2-HUY — đơn chờ tiền chuyển khoản QR và huỷ đơn chờ (open-ketoan modules/pos NT-BH-009, NT-BH-057). Phần QR chưa về KHÔNG nằm trong kiot_sale_payment;
--   tiền về mới thêm dòng thu. Chỉ đơn chờ mới huỷ được; huỷ thì hàng về kho bằng chuyển động 'sale_void' của chính đơn đó.
ALTER TABLE kiot_sale DROP CONSTRAINT IF EXISTS kiot_sale_sale_status_check;
ALTER TABLE kiot_sale ADD CONSTRAINT kiot_sale_sale_status_check CHECK (sale_status IN ('awaiting_payment', 'confirmed', 'voided', 'partially_returned', 'returned'));

ALTER TABLE kiot_sale ADD COLUMN IF NOT EXISTS qr_status text NOT NULL DEFAULT '' CHECK (qr_status IN ('', 'waiting', 'paid', 'cancelled'));
ALTER TABLE kiot_sale ADD COLUMN IF NOT EXISTS qr_total numeric(18,2) NOT NULL DEFAULT 0 CHECK (qr_total >= 0);
ALTER TABLE kiot_sale ADD COLUMN IF NOT EXISTS qr_collection_id text;
ALTER TABLE kiot_sale ADD COLUMN IF NOT EXISTS qr_expires_at timestamptz;
ALTER TABLE kiot_sale ADD COLUMN IF NOT EXISTS qr_paid_at timestamptz;
ALTER TABLE kiot_sale ADD COLUMN IF NOT EXISTS qr_source text NOT NULL DEFAULT '' CHECK (qr_source IN ('', 'bank', 'manual'));
ALTER TABLE kiot_sale ADD COLUMN IF NOT EXISTS qr_confirmed_by text NOT NULL DEFAULT '';
ALTER TABLE kiot_sale ADD COLUMN IF NOT EXISTS qr_note text NOT NULL DEFAULT '' CHECK (length(qr_note) <= 500);
ALTER TABLE kiot_sale ADD COLUMN IF NOT EXISTS voided_at timestamptz;
ALTER TABLE kiot_sale ADD COLUMN IF NOT EXISTS voided_by text NOT NULL DEFAULT '';
ALTER TABLE kiot_sale ADD COLUMN IF NOT EXISTS void_reason text NOT NULL DEFAULT '' CHECK (length(void_reason) <= 500);

-- tổng đơn = đã thu + còn nợ + đối trừ + phần QR chưa về (đơn huỷ: phần QR không bao giờ về)
ALTER TABLE kiot_sale DROP CONSTRAINT IF EXISTS kiot_sale_thu_no;
ALTER TABLE kiot_sale ADD CONSTRAINT kiot_sale_thu_no
  CHECK (paid_total + debt_total + offset_total + CASE WHEN qr_status IN ('waiting', 'cancelled') THEN qr_total ELSE 0 END = total);
ALTER TABLE kiot_sale DROP CONSTRAINT IF EXISTS kiot_sale_cho_qr;
ALTER TABLE kiot_sale ADD CONSTRAINT kiot_sale_cho_qr CHECK (
  (sale_status = 'awaiting_payment') = (qr_status = 'waiting') AND (qr_status <> 'cancelled' OR sale_status = 'voided')
  AND (qr_status = '') = (qr_total = 0) AND (qr_status = '' OR (qr_collection_id IS NOT NULL AND qr_expires_at IS NOT NULL))
  AND (qr_status <> 'paid' OR (qr_paid_at IS NOT NULL AND qr_source <> '')));
CREATE INDEX IF NOT EXISTS kiot_sale_dang_cho ON kiot_sale (tenant_id, quay_id, created_at) WHERE sale_status = 'awaiting_payment';

-- lý do chuyển động kho: thêm 'sale_void'. Danh sách gồm cả lý do chuyển kho của migration 0252 (Lane 4) để hai bên không xoá của nhau
ALTER TABLE kiot_stock_move DROP CONSTRAINT IF EXISTS kiot_stock_move_reason_check;
ALTER TABLE kiot_stock_move ADD CONSTRAINT kiot_stock_move_reason_check
  CHECK (reason IN ('sale', 'sale_void', 'sale_return', 'adjust', 'opening', 'transfer_out', 'transfer_in', 'transfer_return', 'transfer_unreceive'));
