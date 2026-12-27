-- Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
-- [2026-12-27 11:04 AM Johnny Chu - Chu Hoàng Anh] L2-DOC — mã khoản thu (`collectionId` của lõi, ≤ 64 ký tự): một khoản tiền một mã, giữ nguyên qua mọi phiên bản chứng từ
--   để Kế toán nhận ra khoản đã ghi (docs/contracts/ACCOUNTING-PORT-v0-DRAFT.md §4). Mã = kiot:<ULID đơn>:<thứ tự khoản thu trong đơn>, suy lại được từ dữ liệu.
--   Bảng thanh toán chỉ thêm: tắt trigger ĐÚNG trong lúc điền dòng cũ rồi bật lại, cùng một giao dịch; không cột nào khác bị sửa.
ALTER TABLE kiot_sale_payment ADD COLUMN IF NOT EXISTS collection_id text;
ALTER TABLE kiot_sale_payment DISABLE TRIGGER kiot_sale_payment_chi_them;
UPDATE kiot_sale_payment p SET collection_id = x.ma
  FROM (SELECT p2.id, 'kiot:' || split_part(s.doc_ref, ':', 2) || ':' || row_number() OVER (PARTITION BY p2.sale_id ORDER BY p2.id) AS ma
          FROM kiot_sale_payment p2 JOIN kiot_sale s ON s.id = p2.sale_id AND s.tenant_id = p2.tenant_id) x
 WHERE x.id = p.id AND p.collection_id IS NULL;
ALTER TABLE kiot_sale_payment ENABLE TRIGGER kiot_sale_payment_chi_them;
ALTER TABLE kiot_sale_payment ALTER COLUMN collection_id SET NOT NULL;
ALTER TABLE kiot_sale_payment ADD CONSTRAINT kiot_sale_payment_collection CHECK (length(collection_id) BETWEEN 1 AND 64);
CREATE UNIQUE INDEX IF NOT EXISTS kiot_sale_payment_collection_key ON kiot_sale_payment (tenant_id, collection_id);
-- danh sách đơn theo quầy, mới nhất trước (kiot.sale.list)
CREATE INDEX IF NOT EXISTS kiot_sale_quay_moi ON kiot_sale (tenant_id, quay_id, id DESC);
