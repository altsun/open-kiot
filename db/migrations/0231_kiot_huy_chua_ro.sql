-- Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
-- [2026-12-27 02:16 PM Johnny Chu - Chu Hoàng Anh] P4-2B — sửa dòng bản cũ để lại: đơn đã huỷ, đã thử báo Kế toán huỷ nhưng mất trả lời mà vẫn ghi `posted`.
--   Kế toán có thể đã huỷ rồi ⇒ đưa về "chưa rõ"; hàng đợi vẫn giữ việc huỷ nên tự hỏi lại. Đơn vừa huỷ, chưa thử lần nào (attempts = 0) thì `posted` còn đúng: không đụng. Chạy lại không đổi gì thêm.
WITH wrong AS (
  UPDATE kiot_accounting_delivery SET status = 'unknown_timeout', updated_at = now()
   WHERE status = 'posted' AND next_step = 'cancel' AND (attempts > 0 OR lease_until IS NOT NULL)
  RETURNING tenant_id, doc_ref)
UPDATE kiot_sale s SET accounting_status = 'unknown_timeout', updated_at = now()
  FROM wrong w WHERE s.tenant_id = w.tenant_id AND s.doc_ref = w.doc_ref AND s.accounting_status = 'posted';
