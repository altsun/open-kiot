// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-31 05:22 PM Johnny Chu - Chu Hoàng Anh] KT-NGUON — quầy, ca, thu ngân, kênh gửi kèm đơn bán và phiếu trả ở `extra.retail` (bizcity_retail_source@1 §4, open-ketoan docs/contracts/BIZCITY-RETAIL-SOURCE-v1.md).
//   Chỉ để Kế toán lọc và đối chiếu, không ảnh hưởng định khoản: không bao giờ chặn chứng từ, không tính vào mã băm nội dung (so.ts › documentHash).
import { sql } from 'kysely';

interface Named { code: string; name?: string }
/** Khối `extra.retail`. `shift` null = bán ngoài ca. Không có dữ liệu cá nhân của khách. */
export interface RetailContext { v: 1; counter: Named; shift: string | null; cashier: Named; channel: Named; soldAt: string; origin: null }

export interface RetailCols { r_quay: string; r_quay_name: string; r_ca: string | null; r_nguoi: string; r_nguoi_name: string; r_kenh: string; r_kenh_name: string; r_luc: string }

/** Cột ngữ cảnh của một đơn (`s`) hoặc phiếu trả (`r`); câu gọi phải có `q` = kiot_quay và `s` = kiot_sale (kênh lấy theo đơn gốc).
 *  Ca là ca của quầy chứa giờ lập, cùng khoảng hai đầu đóng như lúc tính biên bản chốt (actions/ca.ts › summaryOf). */
export const retailCols = (doc: 's' | 'r') => { const d = sql.ref(doc); return sql`q.code AS r_quay, q.name AS r_quay_name, ${d}.created_by AS r_nguoi, ${d}.created_by_name AS r_nguoi_name, s.source_code AS r_kenh, s.source_name AS r_kenh_name,
      to_char(${d}.created_at AT TIME ZONE 'Asia/Ho_Chi_Minh', 'YYYY-MM-DD"T"HH24:MI:SS') || '+07:00' AS r_luc,
      (SELECT c.id::text FROM kiot_ca c WHERE c.tenant_id = ${d}.tenant_id AND c.quay_id = ${d}.quay_id AND c.opened_at <= ${d}.created_at AND (c.closed_at IS NULL OR c.closed_at >= ${d}.created_at) ORDER BY c.id LIMIT 1) AS r_ca`; };

const named = (code: string, name: string): Named => ({ code, ...(name.trim() ? { name: name.trim().slice(0, 160) } : {}) });

export const retailOf = (h: RetailCols): RetailContext => ({ v: 1, counter: named(h.r_quay, h.r_quay_name), shift: h.r_ca ? `kiot.shift:${h.r_ca}` : null,
  cashier: named(h.r_nguoi, h.r_nguoi_name), channel: named(h.r_kenh, h.r_kenh_name), soldAt: h.r_luc, origin: null });
