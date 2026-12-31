// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-28 10:25 PM Johnny Chu - Chu Hoàng Anh] P-OFF-MAY-CHU — giá, thuế, chương trình khuyến mại như ở một giờ đã qua, đọc từ lịch sử (0286). Bảng gốc chỉ giữ giá trị hiện hành.
import { sql, type RawBuilder } from 'kysely';
import type { Tx } from '../ban-hang/nap.js';

/** Dòng có hiệu lực lúc `at`: dòng gần nhất không muộn hơn `at`. Chưa có thì lấy giá trị đã có từ trước khi mở lịch sử; người gọi phải nói rõ là không biết chắc (`historyGaps`). */
const inForce = (at: Date) => sql`(valid_from <= ${at} OR co_san)`;
const newest = (at: Date) => sql`(valid_from <= ${at}) DESC, valid_from DESC, id DESC`;

/** Thay cho bảng `kiot_hang_ban`: cùng cột, giá trị lúc `at`. */
export const goodsAt = (t: string, ids: readonly string[], at: Date): RawBuilder<unknown> => sql`(SELECT r.* FROM (SELECT DISTINCT ON (item_id) dong FROM kiot_hang_ban_luu
    WHERE tenant_id = ${t}::bigint AND item_id = ANY(${[...ids]}::text[]) AND ${inForce(at)} ORDER BY item_id, ${newest(at)}) x, jsonb_populate_record(NULL::kiot_hang_ban, x.dong) r WHERE x.dong IS NOT NULL)`;
/** Thay cho bảng `kiot_gia`. */
export const pricesAt = (t: string, ids: readonly string[], at: Date): RawBuilder<unknown> => sql`(SELECT x.* FROM (SELECT DISTINCT ON (item_id, unit, kho) tenant_id, item_id, unit, kho, gia FROM kiot_gia_luu
    WHERE tenant_id = ${t}::bigint AND item_id = ANY(${[...ids]}::text[]) AND ${inForce(at)} ORDER BY item_id, unit, kho, ${newest(at)}) x WHERE x.gia IS NOT NULL)`;
/** Thay cho bảng `kiot_khuyen_mai`. */
export const programsAt = (t: string, at: Date): RawBuilder<unknown> => sql`(SELECT r.* FROM (SELECT DISTINCT ON (program_id) dong FROM kiot_khuyen_mai_luu
    WHERE tenant_id = ${t}::bigint AND ${inForce(at)} ORDER BY program_id, ${newest(at)}) x, jsonb_populate_record(NULL::kiot_khuyen_mai, x.dong) r WHERE x.dong IS NOT NULL)`;

/** Mặt hàng mà giá hoặc thuế lúc `at` không biết chắc: giờ hỏi nằm trước mốc đầu tiên còn lưu. */
export async function historyGaps(tx: Tx, t: string, ids: readonly string[], kho: string, at: Date): Promise<string[]> {
  const { rows } = await sql<{ item_id: string }>`SELECT item_id FROM (
      SELECT item_id, valid_from FROM kiot_gia_luu WHERE tenant_id = ${t}::bigint AND item_id = ANY(${[...ids]}::text[]) AND kho IN ('', ${kho}) AND co_san
      UNION ALL SELECT item_id, valid_from FROM kiot_hang_ban_luu WHERE tenant_id = ${t}::bigint AND item_id = ANY(${[...ids]}::text[]) AND co_san) x
    WHERE valid_from > ${at} GROUP BY item_id ORDER BY item_id`.execute(tx);
  return rows.map((r) => r.item_id);
}
/** Có chương trình nào đang hoặc từng bật mà nội dung lúc `at` không biết chắc không. */
export async function programGaps(tx: Tx, t: string, at: Date): Promise<string[]> {
  const { rows } = await sql<{ program_id: string }>`SELECT program_id FROM kiot_khuyen_mai_luu WHERE tenant_id = ${t}::bigint AND co_san AND valid_from > ${at} ORDER BY program_id`.execute(tx);
  return rows.map((r) => r.program_id);
}
