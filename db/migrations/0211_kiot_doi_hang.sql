-- Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
-- [2026-12-27 11:39 AM Johnny Chu - Chu Hoàng Anh] L2-DH — đổi hàng tại quầy (open-ketoan modules/pos exchange-create): phiếu trả + đơn mới trong một giao dịch, tiền hàng trả ĐỐI TRỪ vào đơn mới.
--   Tiền đối trừ không phải tiền thu, cũng không phải tiền chi: phiếu trả ghi hình thức DOI_TRU (không vào két), đơn mới ghi offset_total.
ALTER TABLE kiot_return DROP CONSTRAINT IF EXISTS kiot_return_refund_method_check;
ALTER TABLE kiot_return ADD CONSTRAINT kiot_return_refund_method_check CHECK (refund_method IN ('TM', 'CK', 'DOI_TRU'));
-- mã khoản hoàn (collectionId chiều hoàn, sợi cash.one-collection-one-entry R01 của open-ketoan): cột sinh nên dòng cũ có ngay, bảng chỉ-thêm không phải nới trigger.
--   doc_ref đã duy nhất theo doanh nghiệp nên mã cũng duy nhất; đối trừ / hoàn 0 đồng không có khoản tiền nên không có mã.
ALTER TABLE kiot_return ADD COLUMN IF NOT EXISTS collection_id text
  GENERATED ALWAYS AS (CASE WHEN refund_method = 'DOI_TRU' OR total = 0 THEN NULL ELSE 'kiot:' || split_part(doc_ref, ':', 2) || ':1' END) STORED;

ALTER TABLE kiot_sale ADD COLUMN IF NOT EXISTS offset_total numeric(18,2) NOT NULL DEFAULT 0 CHECK (offset_total >= 0);
ALTER TABLE kiot_sale ADD COLUMN IF NOT EXISTS exchange_return_id bigint REFERENCES kiot_return(id);
ALTER TABLE kiot_sale DROP CONSTRAINT IF EXISTS kiot_sale_thu_no;
ALTER TABLE kiot_sale ADD CONSTRAINT kiot_sale_thu_no CHECK (paid_total + debt_total + offset_total = total);
ALTER TABLE kiot_sale ADD CONSTRAINT kiot_sale_doi_tru CHECK (offset_total = 0 OR exchange_return_id IS NOT NULL);
-- một phiếu trả chỉ đối trừ vào một đơn
CREATE UNIQUE INDEX IF NOT EXISTS kiot_sale_phieu_doi ON kiot_sale (tenant_id, exchange_return_id) WHERE exchange_return_id IS NOT NULL;
