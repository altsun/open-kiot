// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 04:36 PM Johnny Chu - Chu Hoàng Anh] L2-DIEM — sổ điểm trong giao dịch của đơn / phiếu trả: tích khi đơn hoàn tất, hoàn khi trả hàng, hết hạn theo lô. Theo open-ketoan@e387cf7f4:modules/loyalty/api/subscribers/{order-recorded,return-recorded,expire-daily}.ts.
//   Mọi lần ghi khoá dòng kiot_point_account của khách trước rồi mới đọc sổ; khoá này lấy SAU khoá kho và khoá đơn.
import { sql } from 'kysely';
import { availablePoints, earnPoints, expiredPointLots, pointExpiry, reversePoints, tierOf, WALK_IN, type EarnResult, type PointLot, type PointTake } from '@open-kiot/retail-kernel';
import type { Tx } from '../ban-hang/nap.js';
import { EMPTY_PROGRAM, policiesOf, programIn, type ProgramContent } from './luat.js';

export interface Program { version: number; content: ProgramContent; updated_by: string; updated_at: string | null }
/** Bản mới nhất; chưa khai ⇒ phiên bản 0, tắt tích điểm. */
export async function currentProgram(tx: Tx, t: string): Promise<Program> {
  const r = (await sql<{ version: number; content: ProgramContent; created_by_name: string; created_at: Date }>`SELECT version, content, created_by_name, created_at FROM kiot_point_program
    WHERE tenant_id = ${t}::bigint ORDER BY version DESC LIMIT 1`.execute(tx)).rows[0];
  return r ? { version: r.version, content: programIn.parse(r.content), updated_by: r.created_by_name, updated_at: r.created_at.toISOString() } : { version: 0, content: EMPTY_PROGRAM, updated_by: '', updated_at: null };
}

export interface Totals { balance: string; earned: string }
export const totalsOf = async (tx: Tx, t: string, code: string): Promise<Totals> => (await sql<Totals>`SELECT coalesce(sum(points), 0)::text AS balance, coalesce(sum(points) FILTER (WHERE kind IN ('earn', 'reverse')), 0)::text AS earned
  FROM kiot_point_entry WHERE tenant_id = ${t}::bigint AND partner_code = ${code}`.execute(tx)).rows[0]!;

// [2026-12-28 08:51 AM Johnny Chu - Chu Hoàng Anh] L1-KHACH-HANG — tên hạng của nhiều khách trong một lần đọc, cho danh sách khách
/** Hạng theo tổng điểm đã tích; cửa hàng chưa khai chương trình điểm thì không có hạng. */
export async function tierNames(tx: Tx, t: string, codes: readonly string[]): Promise<Map<string, string>> {
  const p = codes.length ? await currentProgram(tx, t) : null;
  if (!p?.version) return new Map();
  const { rows } = await sql<{ code: string; earned: string }>`SELECT partner_code AS code, sum(points)::text AS earned FROM kiot_point_entry
    WHERE tenant_id = ${t}::bigint AND partner_code = ANY(${[...codes]}::text[]) AND kind IN ('earn', 'reverse') GROUP BY partner_code`.execute(tx);
  const earned = new Map(rows.map((r) => [r.code, r.earned]));
  return new Map(codes.map((c) => [c, tierOf(p.content.tiers, earned.get(c) ?? '0').tier.name]));
}

/** Các lô còn điểm của khách. */
export async function lotsOf(tx: Tx, t: string, code: string): Promise<PointLot[]> {
  const { rows } = await sql<{ id: string; at: Date; exp: Date | null; remaining: string }>`SELECT * FROM (
      SELECT e.id::text, e.created_at AS at, e.expires_at AS exp, (e.points - coalesce((SELECT sum(k.points) FROM kiot_point_take k WHERE k.tenant_id = e.tenant_id AND k.lot_id = e.id), 0))::text AS remaining
        FROM kiot_point_entry e WHERE e.tenant_id = ${t}::bigint AND e.partner_code = ${code} AND e.points > 0) x WHERE x.remaining::numeric > 0`.execute(tx);
  return rows.map((r) => ({ id: r.id, earnedAt: r.at.toISOString(), expiresAt: r.exp?.toISOString() ?? null, remaining: r.remaining }));
}

export async function lockAccount(tx: Tx, t: string, code: string): Promise<void> {
  await sql`INSERT INTO kiot_point_account (tenant_id, partner_code) VALUES (${t}::bigint, ${code}) ON CONFLICT DO NOTHING`.execute(tx);
  await sql`SELECT 1 FROM kiot_point_account WHERE tenant_id = ${t}::bigint AND partner_code = ${code} FOR UPDATE`.execute(tx);
}

interface Entry { code: string; kind: 'earn' | 'redeem' | 'expire' | 'reverse' | 'adjust'; points: string; ref: string; by: string; saleId?: string; returnId?: string; expiresAt?: string | null; version?: number; meta?: object; note?: string; takes?: readonly PointTake[] }
export async function addEntry(tx: Tx, t: string, e: Entry): Promise<void> {
  const id = (await sql<{ id: string }>`INSERT INTO kiot_point_entry (tenant_id, partner_code, kind, points, ref_key, sale_id, return_id, expires_at, program_version, meta, note, created_by)
    VALUES (${t}::bigint, ${e.code}, ${e.kind}, ${e.points}::numeric, ${e.ref}, ${e.saleId ?? null}::bigint, ${e.returnId ?? null}::bigint, ${e.expiresAt ?? null}::timestamptz, ${e.version ?? null}, ${JSON.stringify(e.meta ?? {})}::jsonb, ${e.note ?? ''}, ${e.by})
    RETURNING id::text`.execute(tx)).rows[0]!.id;
  for (const k of e.takes ?? []) await sql`INSERT INTO kiot_point_take (tenant_id, entry_id, lot_id, points) VALUES (${t}::bigint, ${id}::bigint, ${k.lotId}::bigint, ${k.points}::numeric)`.execute(tx);
}

/** Lô đã quá hạn mà còn điểm ⇒ một dòng hết hạn đúng phần còn lại. Gọi sau khi khoá khách, trước khi ghi dòng khác. */
export async function expireDue(tx: Tx, t: string, code: string, now: string): Promise<void> {
  for (const l of expiredPointLots(await lotsOf(tx, t, code), now)) {
    await addEntry(tx, t, { code, kind: 'expire', points: `-${l.remaining}`, ref: `expire:${l.id}`, by: 'system', takes: [{ lotId: l.id, points: l.remaining }] });
  }
}

type Item = { itemId: string; qtyBase: string };
/** Điểm một đơn sẽ tích. Khách lẻ hoặc khách chưa có mã: tính theo hạng thấp nhất, chỉ để báo trước. */
export async function previewPoints(tx: Tx, t: string, i: { branch: string; total: string; code: string | undefined; items: readonly Item[]; now: number }): Promise<(EarnResult & { label: string; version: number }) | null> {
  const p = await currentProgram(tx, t);
  if (!p.content.settings.earn) return null;
  const totalEarned = i.code === undefined ? '0' : (await totalsOf(tx, t, i.code)).earned;
  return { ...earnPoints({ settings: p.content.settings, tiers: p.content.tiers, policies: policiesOf(p.content) }, { branch: i.branch, now: i.now, total: i.total, totalEarned, items: i.items }), label: p.content.settings.label, version: p.version };
}

/** Tích điểm cho đơn vừa hoàn tất của khách có mã; mỗi đơn một dòng. Trả số điểm đã tích. */
export async function earnForSale(tx: Tx, t: string, docRef: string, by: string): Promise<string> {
  const s = (await sql<{ id: string; code: string; total: string; branch: string; created_at: Date; items: Item[] }>`SELECT s.id::text, s.partner_code AS code, s.total::text, q.chi_nhanh AS branch, s.created_at,
      (SELECT coalesce(json_agg(json_build_object('itemId', l.item_id, 'qtyBase', l.qty_base::text)), '[]'::json) FROM kiot_sale_line l WHERE l.tenant_id = s.tenant_id AND l.sale_id = s.id AND NOT l.is_gift) AS items
    FROM kiot_sale s JOIN kiot_quay q ON q.id = s.quay_id AND q.tenant_id = s.tenant_id WHERE s.tenant_id = ${t}::bigint AND s.doc_ref = ${docRef} AND s.sale_status = 'confirmed'`.execute(tx)).rows[0];
  if (!s || s.code === WALK_IN || s.code === '' || !(await currentProgram(tx, t)).content.settings.earn) return '0';
  await lockAccount(tx, t, s.code);
  await expireDue(tx, t, s.code, new Date().toISOString());
  const e = await previewPoints(tx, t, { branch: s.branch, total: s.total, code: s.code, items: s.items, now: s.created_at.getTime() });
  if (!e || e.points <= 0) return '0';
  await addEntry(tx, t, { code: s.code, kind: 'earn', points: String(e.points), ref: `earn:${docRef}`, by, saleId: s.id, version: e.version, expiresAt: pointExpiry(s.created_at.toISOString(), e.keepDays),
    meta: { total: s.total, tier: e.tier.key, multiplier: e.multiplier, details: e.details.map((d) => ({ code: d.code, points: d.points })) } });
  return String(e.points);
}

/** Hoàn điểm của đơn theo tiền trả. Khách đã tiêu bớt thì trừ hết phần còn và ghi rõ còn thiếu bao nhiêu. */
export async function reverseForReturn(tx: Tx, t: string, i: { saleId: string; returnId: string; docRef: string; refund: string; by: string }): Promise<void> {
  const e = (await sql<{ id: string; code: string; points: string; total: string; before: string }>`SELECT e.id::text, e.partner_code AS code, e.points::text, s.total::text,
      (SELECT coalesce(sum(r.total), 0)::text FROM kiot_return r WHERE r.tenant_id = e.tenant_id AND r.sale_id = e.sale_id AND r.id <> ${i.returnId}::bigint) AS before
    FROM kiot_point_entry e JOIN kiot_sale s ON s.id = e.sale_id AND s.tenant_id = e.tenant_id WHERE e.tenant_id = ${t}::bigint AND e.sale_id = ${i.saleId}::bigint AND e.kind = 'earn'`.execute(tx)).rows[0];
  if (!e) return;
  await lockAccount(tx, t, e.code);
  const r = reversePoints(await lotsOf(tx, t, e.code), { lotId: e.id, earned: e.points, saleTotal: e.total, returnedBefore: e.before, refund: i.refund, now: new Date().toISOString() });
  if (!r.takes.length) return;
  await addEntry(tx, t, { code: e.code, kind: 'reverse', points: `-${r.points}`, ref: `reverse:${i.docRef}`, by: i.by, saleId: i.saleId, returnId: i.returnId, meta: { due: r.due }, takes: r.takes,
    note: Number(r.points) < r.due ? `Khách chỉ còn ${r.points} điểm, phải hoàn ${r.due}` : '' });
}

/** Mã hạng thành viên của khách theo tổng điểm đã tích. */
export const memberTierOf = async (tx: Tx, t: string, code: string): Promise<string> => tierOf((await currentProgram(tx, t)).content.tiers, (await totalsOf(tx, t, code)).earned).tier.key;
/** Điểm của khách cho màn bán và màn khách. */
export async function pointsOf(tx: Tx, t: string, code: string) {
  const [p, sum, lots, now] = [await currentProgram(tx, t), await totalsOf(tx, t, code), await lotsOf(tx, t, code), new Date()];
  const at = now.toISOString(), soon = new Date(now.getTime() + 30 * 86_400_000).toISOString(), { tier, next, toNext } = tierOf(p.content.tiers, sum.earned);
  const due = lots.filter((l) => l.expiresAt !== null && l.expiresAt > at && l.expiresAt <= soon).sort((a, b) => a.expiresAt!.localeCompare(b.expiresAt!)), first = due[0]?.expiresAt ?? null;
  return { enabled: p.content.settings.earn, label: p.content.settings.label, balance: sum.balance, available: availablePoints(lots, at), total_earned: sum.earned, tier, next, toNext,
    soon: first === null ? null : { at: first, points: availablePoints(due.filter((l) => l.expiresAt === first), at) } };
}
export interface HistoryRow { kind: string; points: string; at: Date; expires_at: Date | null; sale_no: string | null; return_no: string | null; note: string }
export const pointHistory = async (tx: Tx, t: string, code: string): Promise<HistoryRow[]> => (await sql<HistoryRow>`SELECT e.kind, e.points::text, e.created_at AS at, e.expires_at, s.sale_no, r.return_no, e.note
  FROM kiot_point_entry e LEFT JOIN kiot_sale s ON s.id = e.sale_id AND s.tenant_id = e.tenant_id LEFT JOIN kiot_return r ON r.id = e.return_id AND r.tenant_id = e.tenant_id
  WHERE e.tenant_id = ${t}::bigint AND e.partner_code = ${code} ORDER BY e.id DESC LIMIT 50`.execute(tx)).rows;
