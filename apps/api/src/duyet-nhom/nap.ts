// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-28 02:05 AM Johnny Chu - Chu Hoàng Anh] L3-DANH-MUC-BAN — đọc nhóm hàng và mặt hàng của một nhóm cho màn bán. PORT open-pos@104b3075:functions/ajax/class-tgs-pos-ajax-product.php:266,569,695,1164.
import { sql } from 'kysely';
import { backDays, BEST_SELLING_DAYS, bestSellingPeriod, BROWSE_MAX, expandGroups, IDLE_CANDIDATES, IDLE_DAYS, IDLE_LOOKBACK_DAYS, idleItems, idlePeriod, unitPriceOf } from '@open-kiot/retail-kernel';
import { loadItemHeads, type QuayBan, type Tx } from '../ban-hang/nap.js';
import { donTinh, nhomHang } from '../bao-cao/nap.js';

export type BrowseFilter = 'strategic' | 'under_24m' | 'all' | 'best_selling' | 'idle_stock';
export interface BrowseHit { id: string; qty_sold?: string; revenue?: string; idle_days?: number | null; stock_value?: string }

export const activeGroups = async (tx: Tx, t: string) => (await nhomHang(tx, t)).filter((g) => g.on);
export const shownGroups = async (tx: Tx, t: string, branch: string): Promise<string[]> =>
  (await sql<{ nhom: string[] }>`SELECT nhom FROM kiot_nhom_hien WHERE tenant_id = ${t}::bigint AND chi_nhanh = ${branch}`.execute(tx)).rows[0]?.nhom ?? [];
/** Số mặt hàng đang dùng nằm đúng ở từng nhóm. */
export const groupCounts = async (tx: Tx, t: string): Promise<Map<string, number>> => new Map((await sql<{ code: string; n: number }>`SELECT g.code, count(*)::int AS n
    FROM cc_items i JOIN cc_categories g ON g.tenant_id = i.tenant_id AND g.id = i.category_id AND g.kind = 'group' WHERE i.tenant_id = ${t}::bigint AND i.status <> 'retired' GROUP BY g.code`.execute(tx)).rows.map((r) => [r.code, r.n]));

/** Mặt hàng đang dùng, được phép bán, thuộc nhóm đang xem (gồm nhóm con). */
const sellable = (t: string, groups: readonly string[] | null) => sql`i.tenant_id = ${t}::bigint AND i.status <> 'retired'
  AND NOT EXISTS (SELECT 1 FROM kiot_hang_ban c WHERE c.tenant_id = i.tenant_id AND c.item_id = i.id AND c.khong_ban)
  AND (${groups as string[] | null}::text[] IS NULL OR EXISTS (SELECT 1 FROM cc_categories g WHERE g.tenant_id = i.tenant_id AND g.id = i.category_id AND g.code = ANY(${groups as string[] | null}::text[])))`;
const stock = (t: string, kho: string) => sql`LEFT JOIN kiot_stock_balance b ON b.tenant_id = ${t}::bigint AND b.item_id = i.id AND b.kho = ${kho}`;

export async function browse(tx: Tx, t: string, quay: QuayBan, today: string, f: { group: string; filter: BrowseFilter; period: string; page: number; per_page: number }): Promise<{ total: number; period: string; hits: BrowseHit[] }> {
  const groups = f.group ? expandGroups([f.group], await nhomHang(tx, t)) : null, skip = (f.page - 1) * f.per_page;
  const page = (period: string, all: BrowseHit[]) => ({ total: all.length, period, hits: all.slice(skip, skip + f.per_page) });
  if (f.filter === 'best_selling') {
    const period = bestSellingPeriod(f.period), from = backDays(today, BEST_SELLING_DAYS[period]);
    return page(period, (await sql<BrowseHit>`SELECT i.id, sum(l.qty_base)::text AS qty_sold, sum(l.gross)::text AS revenue FROM kiot_sale s JOIN kiot_sale_line l ON l.tenant_id = s.tenant_id AND l.sale_id = s.id AND NOT l.is_gift
        JOIN cc_items i ON i.id = l.item_id WHERE ${donTinh({ t, cn: quay.chiNhanh, from, to: today })} AND ${sellable(t, groups)}
       GROUP BY i.id, i.name ORDER BY sum(l.qty_base) DESC, sum(l.gross) DESC, i.name, i.id LIMIT ${BROWSE_MAX}`.execute(tx)).rows);
  }
  if (f.filter === 'idle_stock') {
    const period = idlePeriod(f.period), { rows } = await sql<{ id: string; name: string; stock: string; last: string | null }>`WITH c AS (SELECT i.id, i.name, b.qty_base FROM cc_items i ${stock(t, quay.kho)} WHERE ${sellable(t, groups)} AND b.qty_base > 0
         ORDER BY b.qty_base DESC, i.name, i.id LIMIT ${IDLE_CANDIDATES})
      SELECT c.id, c.name, c.qty_base::text AS stock, (SELECT to_char(max(s.business_date), 'YYYY-MM-DD') FROM kiot_sale_line l JOIN kiot_sale s ON s.tenant_id = l.tenant_id AND s.id = l.sale_id
         WHERE l.tenant_id = ${t}::bigint AND l.item_id = c.id AND ${donTinh({ t, cn: quay.chiNhanh, from: backDays(today, IDLE_LOOKBACK_DAYS), to: today })}) AS last FROM c`.execute(tx);
    const heads = await loadItemHeads(tx, t, rows.map((r) => r.id), quay.kho);
    return page(period, idleItems(rows.map((r) => { const h = heads.get(r.id); return { id: r.id, name: r.name, stock: r.stock, lastSold: r.last, price: h ? unitPriceOf(h, h.units[0]!.unit) : null }; }), today, IDLE_DAYS[period]).slice(0, BROWSE_MAX));
  }
  const only = f.filter === 'under_24m' ? sql`EXISTS (SELECT 1 FROM kiot_hang_duoi_24 u WHERE u.tenant_id = i.tenant_id AND u.sku = i.code)`
    : f.filter === 'strategic' ? sql`EXISTS (SELECT 1 FROM kiot_hang_ban h JOIN kiot_nhom_chien_luoc n ON n.tenant_id = h.tenant_id AND n.ma = h.nhom_cl AND NOT n.ngung WHERE h.tenant_id = i.tenant_id AND h.item_id = i.id)` : sql`true`;
  const { rows } = await sql<{ id: string }>`SELECT i.id FROM cc_items i ${stock(t, quay.kho)} WHERE ${sellable(t, groups)} AND ${only} ORDER BY coalesce(b.qty_base, 0) DESC, i.name, i.id LIMIT ${f.per_page} OFFSET ${skip}`.execute(tx);
  const n = (await sql<{ n: number }>`SELECT count(*)::int AS n FROM cc_items i WHERE ${sellable(t, groups)} AND ${only}`.execute(tx)).rows[0]!.n;
  return { total: n, period: '', hits: rows };
}
