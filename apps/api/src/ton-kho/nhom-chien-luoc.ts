// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 11:30 PM Johnny Chu - Chu Hoàng Anh] L4-HCL — nhóm chiến lược của mặt hàng và thứ tự nhóm. ADAPT open-pos@104b3075:include/class-tgs-pos-expiring-products.php:445 (sort_products, get_strategic_mapping_for_skus, build_strategic_group_label, normalize_path_for_sort).
import { sql } from 'kysely';
import type { Tx } from '../ban-hang/nap.js';

export interface StrategicGroup { code: string; label: string; order: number }
/** Đường dẫn không phân hoa thường, bỏ khoảng trắng và đoạn rỗng; trống thì sau cùng. */
export const pathKey = (p: string): string => p.replaceAll('\\', '/').split('/').map((s) => s.trim().toLowerCase()).filter(Boolean).join('/') || 'zzz';

/** Nhóm đang dùng của từng mặt hàng; thứ tự đánh trong các nhóm có mặt: theo đường dẫn, cùng đường dẫn thì nhóm khai trước. */
export async function nhomChienLuoc(tx: Tx, t: string, ids: readonly string[]): Promise<Map<string, StrategicGroup>> {
  if (!ids.length) return new Map();
  const { rows } = await sql<{ item_id: string; id: string; ma: string; ten: string; duong_dan: string }>`SELECT h.item_id, n.id::text AS id, n.ma, n.ten, n.duong_dan FROM kiot_hang_ban h
    JOIN kiot_nhom_chien_luoc n ON n.tenant_id = h.tenant_id AND n.ma = h.nhom_cl AND NOT n.ngung
    WHERE h.tenant_id = ${t}::bigint AND h.item_id IN (${sql.join([...ids])}) ORDER BY n.id`.execute(tx);
  const nhom = [...new Map(rows.map((r) => [r.ma, pathKey(r.duong_dan)]))].sort((a, b) => (a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : 0)).map(([ma]) => ma);
  return new Map(rows.map((r) => [r.item_id, { code: r.ma, label: r.ten.trim() ? `${r.ma} - ${r.ten.trim()}` : r.ma, order: nhom.indexOf(r.ma) }]));
}
