// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-28 01:58 AM Johnny Chu - Chu Hoàng Anh] L4-LECH-TON — kho của quầy còn lệch với bản đối chiếu mới nhất mà chưa giải trình thì chưa bán.
//   Port open-pos@104b3075:includes/class-tgs-pos-recon-gate.php evaluate(). Thiếu dữ liệu, tắt công tắc, ngoài giờ ⇒ cho bán: chặn nhầm hại hơn bỏ sót.
import { sql } from 'kysely';
import type { ActionContext } from '@bizcity/platform/core/actions';
import { Errors } from '@bizcity/platform/core/errors';
import type { Tx } from '../ban-hang/nap.js';
import { qty } from '../chuyen-kho/nap.js';
import { vnTime } from '../khung-gio/luat.js';

export const TU = '06:30', DEN = '20:00';
export interface Cong { enabled: boolean; scope: 'all' | 'selected'; branches: string[]; all_day: boolean; by: string; changed_at: string | null }
export interface Ban { id: string; nguon: string; chot_luc: Date }
export interface DongLech { item_id: string; sku: string; name: string; unit: string; expected: string; on_hand: string; diff: string; note: string }
/** Vì sao đang chặn hay không chặn. */
export type LyDo = 'off' | 'no_snapshot' | 'settled' | 'not_in_snapshot' | 'matched' | 'diff';
interface Quay { kho: string; chiNhanh: string }

export async function cong(tx: Tx, t: string): Promise<Cong> {
  const r = (await sql<{ enabled: boolean; scope: 'all' | 'selected'; branches: string[]; all_day: boolean; by: string; at: Date }>`SELECT bat AS enabled, pham_vi AS scope, chi_nhanh AS branches, moi_gio AS all_day, updated_by_name AS by, updated_at AS at
    FROM kiot_chan_ban_lech_ton WHERE tenant_id = ${t}::bigint`.execute(tx)).rows[0];
  return r ? { enabled: r.enabled, scope: r.scope, branches: r.branches, all_day: r.all_day, by: r.by, changed_at: r.at.toISOString() } : { enabled: false, scope: 'all', branches: [], all_day: false, by: '', changed_at: null };
}
export const apDung = (c: Cong, branch: string): boolean => c.enabled && (c.scope === 'selected') === c.branches.includes(branch);
export const trongGio = (c: Pick<Cong, 'all_day'>, hhmm: string): boolean => c.all_day || (hhmm >= TU && hhmm < DEN);

export async function banMoi(tx: Tx, t: string, lock = false): Promise<Ban | undefined> {
  return (await sql<Ban>`SELECT id::text, nguon, chot_luc FROM kiot_doi_chieu_ton WHERE tenant_id = ${t}::bigint ORDER BY id DESC LIMIT 1 ${lock ? sql`FOR UPDATE` : sql``}`.execute(tx)).rows[0];
}
/** Tình trạng của kho so với bản mới nhất, tính ngay lúc hỏi. Lệch dưới 0,01 coi như khớp; lệch nhiều đứng trước. */
export async function danhGia(tx: Tx, t: string, quay: Quay, c: Cong, lock = false): Promise<{ reason: LyDo; ban?: Ban; lines: DongLech[] }> {
  if (!apDung(c, quay.chiNhanh)) return { reason: 'off', lines: [] };
  const ban = await banMoi(tx, t, lock);
  if (!ban) return { reason: 'no_snapshot', lines: [] };
  const co = (await sql<{ xong: boolean; co: boolean }>`SELECT EXISTS (SELECT 1 FROM kiot_doi_chieu_ton_xong WHERE doi_chieu_id = ${ban.id}::bigint AND kho = ${quay.kho}) AS xong,
    EXISTS (SELECT 1 FROM kiot_doi_chieu_ton_dong WHERE doi_chieu_id = ${ban.id}::bigint AND kho = ${quay.kho}) AS co`.execute(tx)).rows[0]!;
  if (co.xong || !co.co) return { reason: co.xong ? 'settled' : 'not_in_snapshot', ban, lines: [] };
  const { rows } = await sql<DongLech>`SELECT d.item_id, i.code AS sku, i.name, i.uom AS unit, d.qty::text AS expected, coalesce(b.qty_base, 0)::text AS on_hand, (coalesce(b.qty_base, 0) - d.qty)::text AS diff, coalesce(g.note, '') AS note
      FROM kiot_doi_chieu_ton_dong d JOIN cc_items i ON i.id = d.item_id AND i.tenant_id = d.tenant_id AND i.status <> 'retired'
      LEFT JOIN kiot_stock_balance b ON b.tenant_id = d.tenant_id AND b.item_id = d.item_id AND b.kho = d.kho
      LEFT JOIN kiot_doi_chieu_ton_ghi_chu g ON g.doi_chieu_id = d.doi_chieu_id AND g.kho = d.kho AND g.item_id = d.item_id
     WHERE d.doi_chieu_id = ${ban.id}::bigint AND d.kho = ${quay.kho} AND abs(coalesce(b.qty_base, 0) - d.qty) >= 0.01 ORDER BY abs(coalesce(b.qty_base, 0) - d.qty) DESC, i.code`.execute(tx);
  const lines = rows.map((r) => ({ ...r, expected: qty(r.expected), on_hand: qty(r.on_hand), diff: qty(r.diff) }));
  return { reason: lines.length ? 'diff' : 'matched', ban, lines };
}

/** Ghi dấu đã giải trình cho kho. Bản đối chiếu sau thì hỏi lại từ đầu. */
export async function ghiXong(ctx: Pick<ActionContext, 'data' | 'tenant' | 'actor'>, ban: Ban, kho: string, x: { count_id: string; note: string; lines: readonly DongLech[] } | null): Promise<void> {
  await sql`INSERT INTO kiot_doi_chieu_ton_xong (tenant_id, doi_chieu_id, kho, cach, count_id, note, lines, by_actor, by_name) VALUES (${ctx.tenant.id}::bigint, ${ban.id}::bigint, ${kho}, ${x ? 'can_hang' : 'da_khop'},
    ${x?.count_id ?? ''}, ${x?.note ?? ''}, ${JSON.stringify(x?.lines ?? [])}::jsonb, ${ctx.actor.id}, ${ctx.actor.name.slice(0, 200)}) ON CONFLICT (doi_chieu_id, kho) DO NOTHING`.execute(ctx.data.tx as unknown as Tx);
}

/** Cổng trước khi ra đơn. Vốn đã khớp thì ghi dấu luôn, đơn sau khỏi so lại cả kho. */
export async function chanLechTon(ctx: ActionContext, quay: Quay, now = new Date()): Promise<void> {
  const tx = ctx.data.tx as unknown as Tx, c = await cong(tx, ctx.tenant.id);
  if (!c.enabled || !trongGio(c, vnTime(now))) return;
  const d = await danhGia(tx, ctx.tenant.id, quay, c);
  if (d.reason === 'matched') await ghiXong(ctx, d.ban!, quay.kho, null);
  if (d.reason !== 'diff') return;
  throw Errors.conflict(`Kho ${quay.kho} còn ${d.lines.length} mặt hàng lệch với bản đối chiếu "${d.ban!.nguon}" chưa giải trình: vào Thiết lập › Chênh lệch tồn, giải trình rồi cân hàng thì bán tiếp được`,
    { code: 'STOCK_DIFF_UNSETTLED', kho: quay.kho, count: d.lines.length });
}
