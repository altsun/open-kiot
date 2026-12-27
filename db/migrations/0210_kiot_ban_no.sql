-- Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
-- [2026-12-27 11:19 AM Johnny Chu - Chu Hoàng Anh] L2-NO — bán ghi nợ (open-ketoan modules/pos NT-BH-108): đơn ghi số ĐÃ THU và số CÒN NỢ lúc bán, kèm SĐT người nợ; lý do giảm tay / quà tay ở dòng (NT-BH-087).
--   Kiot không giữ sổ công nợ: số dư của khách và phiếu thu nợ thuộc Kế toán (ADR-0002). debt_total chỉ là phần chưa thu tại quầy lúc xác nhận.
ALTER TABLE kiot_sale ADD COLUMN IF NOT EXISTS debt_total numeric(18,2) NOT NULL DEFAULT 0 CHECK (debt_total >= 0);
ALTER TABLE kiot_sale ADD COLUMN IF NOT EXISTS partner_phone text NOT NULL DEFAULT '' CHECK (partner_phone ~ '^[0-9]{0,30}$');
ALTER TABLE kiot_sale_line ADD COLUMN IF NOT EXISTS manual_reason text NOT NULL DEFAULT '' CHECK (length(manual_reason) <= 200);
-- đơn cũ đều thu đủ (luật bán trước đây chặn trả thiếu); dòng nào lệch thì phần lệch là phần chưa thu
UPDATE kiot_sale SET debt_total = total - paid_total WHERE paid_total < total;
ALTER TABLE kiot_sale ADD CONSTRAINT kiot_sale_thu_no CHECK (paid_total + debt_total = total);
-- có nợ thì phải biết ai nợ: không để khách lẻ vô danh
ALTER TABLE kiot_sale ADD CONSTRAINT kiot_sale_nguoi_no CHECK (debt_total = 0 OR (partner_code <> 'KHACH-LE' AND partner_name <> '' AND partner_phone <> '')) NOT VALID;
