-- Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
-- [2026-12-27 01:36 PM Johnny Chu - Chu Hoàng Anh] P4-3 — hai khung nhìn chỉ đọc cho màn quản trị "Gửi Kế toán" (defineEntity cần id, tenant_id, created_by, updated_at).
--   security_invoker: RLS của bảng gốc áp theo người gọi, khung nhìn không mở đường vòng sang cửa hàng khác. Nội dung chứng từ (payload) không đưa ra màn.
CREATE OR REPLACE VIEW kiot_accounting_queue WITH (security_invoker = true) AS
  SELECT d.id, d.tenant_id, coalesce(s.sale_no, r.return_no, d.doc_ref) AS name, d.doc_ref, d.doc_type, d.version, d.business_date,
         -- đơn đã huỷ mà Kế toán chưa xác nhận: nói đang huỷ, không để màn hiện "đã ghi sổ" như bình thường
         CASE WHEN d.cancel_requested_at IS NOT NULL AND d.status NOT IN ('cancelled', 'rejected_blocked') THEN 'cancelling' ELSE d.status END AS status, d.ledger,
         d.code AS error_code, d.message, d.attempts, d.sent_count,
         -- thứ tự mặc định của màn: việc cần người đứng trước
         CASE WHEN d.status IN ('rejected_blocked', 'accepted_error') THEN 1 WHEN d.next_step <> 'none' THEN 2 ELSE 3 END AS priority, ''::text AS created_by, d.created_at, d.updated_at
    FROM kiot_accounting_delivery d
    LEFT JOIN kiot_sale s ON s.tenant_id = d.tenant_id AND s.doc_ref = replace(d.doc_ref, 'kiot.qr_receipt:', 'kiot.sale:')
    LEFT JOIN kiot_return r ON r.tenant_id = d.tenant_id AND r.doc_ref = d.doc_ref;

CREATE OR REPLACE VIEW kiot_accounting_connection WITH (security_invoker = true) AS
  SELECT c.tenant_id AS id, c.tenant_id, c.remote_tenant AS name, c.base_url,
         CASE WHEN c.paused_at IS NOT NULL THEN 'paused' WHEN NOT c.enabled THEN 'off' WHEN c.open_until > now() THEN 'resting' ELSE 'sending' END AS state,
         c.pause_reason, c.failures, to_char(c.last_ok_at AT TIME ZONE 'Asia/Ho_Chi_Minh', 'YYYY-MM-DD HH24:MI') AS last_ok,
         c.updated_by AS created_by, c.connected_at AS created_at, c.updated_at
    FROM kiot_accounting_shop c;
