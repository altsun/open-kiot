-- Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
-- [2026-12-27 03:10 PM Johnny Chu - Chu Hoàng Anh] P4-3CT — hàng đợi gửi Kế toán nhận thêm phiếu chuyển tiền và phiếu chuyển kho; số chứng từ lưu ngay ở việc gửi để màn đọc được mọi loại.
ALTER TABLE kiot_accounting_delivery ADD COLUMN IF NOT EXISTS doc_no text NOT NULL DEFAULT '' CHECK (length(doc_no) <= 64);
ALTER TABLE kiot_accounting_delivery DROP CONSTRAINT IF EXISTS kiot_accounting_delivery_doc_type_check;
ALTER TABLE kiot_accounting_delivery ADD CONSTRAINT kiot_accounting_delivery_doc_type_check CHECK (doc_type IN ('sale', 'sale_return', 'customer_payment', 'cash_transfer', 'transfer'));
ALTER TABLE kiot_accounting_delivery DROP CONSTRAINT IF EXISTS kiot_accounting_delivery_doc_ref_check;
ALTER TABLE kiot_accounting_delivery ADD CONSTRAINT kiot_accounting_delivery_doc_ref_check CHECK (doc_ref ~ '^kiot\.[a-z_-]+:\S{1,120}$');

CREATE OR REPLACE VIEW kiot_accounting_queue WITH (security_invoker = true) AS
  SELECT d.id, d.tenant_id, coalesce(nullif(d.doc_no, ''), s.sale_no, r.return_no, d.doc_ref) AS name, d.doc_ref, d.doc_type, d.version, d.business_date,
         CASE WHEN d.cancel_requested_at IS NOT NULL AND d.status NOT IN ('cancelled', 'rejected_blocked') THEN 'cancelling' ELSE d.status END AS status, d.ledger,
         d.code AS error_code, d.message, d.attempts, d.sent_count,
         CASE WHEN d.status IN ('rejected_blocked', 'accepted_error') THEN 1 WHEN d.next_step <> 'none' THEN 2 ELSE 3 END AS priority, ''::text AS created_by, d.created_at, d.updated_at
    FROM kiot_accounting_delivery d
    LEFT JOIN kiot_sale s ON s.tenant_id = d.tenant_id AND s.doc_ref = replace(d.doc_ref, 'kiot.qr_receipt:', 'kiot.sale:')
    LEFT JOIN kiot_return r ON r.tenant_id = d.tenant_id AND r.doc_ref = d.doc_ref;
