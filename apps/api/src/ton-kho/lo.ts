// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 03:07 PM Johnny Chu - Chu Hoàng Anh] L4-LO-1 — nơi duy nhất ghi kiot_lot_move (ADR-0012 §3). Ai ghi kiot_stock_move thì gọi phanLo ngay sau đó, trong cùng giao dịch, khi đang giữ khoá dòng
//   kiot_stock_balance của (kho, mặt hàng): khoá đó nối đuôi các phiếu nên hai phiếu không cùng lấy một lô. Mặt hàng chưa từng có lô thì không ghi gì.
import { sql } from 'kysely';
import { Errors } from '@bizcity/platform/core/errors';
import { checkLotCount, fillLots, lotCountDiff, pickLots, previousRoundKey, type ChosenLot, type CountedLot, type LotOnHand, type LotQty } from '@open-kiot/retail-kernel';
import type { Tx } from '../ban-hang/nap.js';
import { khoLedger } from '../chuyen-kho/nap.js';

export interface PhanLo { ref: string; reason: string; /** bỏ trống = mọi dòng của phiếu cùng lý do */ keys?: readonly string[]; /** ngày bán: bỏ lô hết hạn trước ngày này */ saleDate?: string;
  /** [2026-12-27 07:35 PM Johnny Chu - Chu Hoàng Anh] L2-KM5 — chỉ khi bán (reason 'sale'): khoá dòng ⇒ lô đã tính khuyến mại, lấy trước; thiếu thì tự chọn theo hạn như thường. */ uuTien?: ReadonlyMap<string, readonly LotQty[]> }
interface Move { id: string; item_id: string; kho: string; qty: string; key: string }

export async function phanLo(tx: Tx, t: string, p: PhanLo): Promise<void> {
  const { rows } = await sql<Move>`SELECT m.id::text, m.item_id, m.kho, m.qty_base::text AS qty, m.source_line_key AS key FROM kiot_stock_move m
    WHERE m.tenant_id = ${t}::bigint AND m.source_doc_ref = ${p.ref} AND m.reason = ${p.reason} AND (${p.keys ? [...p.keys] : null}::text[] IS NULL OR m.source_line_key = ANY(${p.keys ? [...p.keys] : null}::text[]))
      AND EXISTS (SELECT 1 FROM kiot_lot l WHERE l.tenant_id = m.tenant_id AND l.item_id = m.item_id) ORDER BY m.id`.execute(tx);
  const chon = await loChon(tx, t, p); // dòng đã chọn lô lấy trước, để dòng tự động cùng mặt hàng không lấy mất lô đó
  const uu = p.reason === 'sale' ? p.uuTien : undefined, truoc = (r: Move) => chon.has(r.key) || uu?.has(r.key) === true;
  for (const m of [...rows.filter(truoc), ...rows.filter((r) => !truoc(r))]) {
    const lo = chon.get(m.key), ton = m.qty.startsWith('-') ? await tonLo(tx, t, m.kho, m.item_id) : [], uuDong = uu?.get(m.key)?.filter((u) => ton.some((x) => x.lotId === u.lotId && !(p.saleDate && x.expDate && x.expDate < p.saleDate)));
    const goc = lo ? [] : uuDong ?? await loGoc(tx, t, p, m), ra = m.qty.startsWith('-');
    const phan = ra ? pickLots(m.qty.slice(1), ton, { origin: goc, ...(p.saleDate ? { saleDate: p.saleDate } : {}), ...(lo ? { chosen: lo } : {}) }) : fillLots(m.qty, goc);
    for (const x of phan) {
      await sql`INSERT INTO kiot_lot_move (tenant_id, move_id, lot_id, item_id, kho, qty_base, how, doc_ref, created_by)
        SELECT tenant_id, id, ${x.lotId}::bigint, item_id, kho, sign(qty_base) * ${x.qty}::numeric, ${uuDong ? 'fefo' : x.how}, source_doc_ref, created_by FROM kiot_stock_move WHERE id = ${m.id}::bigint`.execute(tx);
    }
  }
}

/** [2026-12-27 03:37 PM Johnny Chu - Chu Hoàng Anh] L4-LO-CHON — lô người lập chọn trên dòng phiếu chuyển kho; chỉ dùng lúc xuất, các bước sau theo lô đã xuất. */
async function loChon(tx: Tx, t: string, p: PhanLo): Promise<Map<string, ChosenLot>> {
  if (p.reason !== 'transfer_out') return new Map();
  const { rows } = await sql<ChosenLot & { k: string }>`SELECT d.line_key AS k, d.lot_no AS "lotNo", to_char(d.exp_date, 'YYYY-MM-DD') AS "expDate" FROM kiot_chuyen_kho c JOIN kiot_chuyen_kho_dong d ON d.tenant_id = c.tenant_id AND d.transfer_id = c.id
    WHERE c.tenant_id = ${t}::bigint AND c.transfer_ref = ${p.ref} AND d.lot_no <> ''`.execute(tx);
  return new Map(rows.map((r) => [r.k, { lotNo: r.lotNo, expDate: r.expDate }]));
}

/** Tồn từng lô còn hàng của một mặt hàng ở một kho. */
export async function tonLo(tx: Tx, t: string, kho: string, item: string): Promise<LotOnHand[]> {
  return (await sql<LotOnHand>`SELECT l.id::text AS "lotId", l.lot_no AS "lotNo", to_char(l.exp_date, 'YYYY-MM-DD') AS "expDate", to_char(l.first_date, 'YYYY-MM-DD') AS "firstDate", sum(m.qty_base)::text AS qty
    FROM kiot_lot_move m JOIN kiot_lot l ON l.id = m.lot_id WHERE m.tenant_id = ${t}::bigint AND m.kho = ${kho} AND m.item_id = ${item} GROUP BY l.id HAVING sum(m.qty_base) > 0`.execute(tx)).rows;
}

/** Các lô mà chuyển động này phải theo, thứ tự như lúc đi. Khoá dòng có tiền tố ("2:a", "bo:2:a", "huy:a"): phần cuối là dòng của phiếu. */
async function loGoc(tx: Tx, t: string, p: PhanLo, m: Move): Promise<LotQty[]> {
  const dong = m.key.replace(/^.*:/, ''), ck = p.ref.startsWith('kiot.transfer:');
  const cua = async (reason: string, key: string) => (await sql<LotQty>`SELECT x.lot_id::text AS "lotId", abs(x.qty_base)::text AS qty FROM kiot_lot_move x JOIN kiot_stock_move s ON s.id = x.move_id
    WHERE s.tenant_id = ${t}::bigint AND s.source_doc_ref = ${p.ref} AND s.reason = ${reason} AND s.source_line_key = ${key} AND s.item_id = ${m.item_id} ORDER BY x.id`.execute(tx)).rows;
  const truoc = p.reason === 'transfer_out' ? previousRoundKey(m.key) : null; // [2026-12-28 02:17 AM Johnny Chu - Chu Hoàng Anh] L4-CHUYEN-LAI — xuất lại: ưu tiên đúng lô đã quay về ở đợt trước
  if (truoc) return cua('transfer_return', truoc);
  switch (p.reason) {
    case 'sale_void': return cua('sale', m.key);
    case 'sale_return': return conLai(tx, t, dong, sql`s.reason IN ('sale', 'sale_return') AND s.source_doc_ref IN (SELECT d.ref FROM kiot_return r JOIN kiot_sale b ON b.tenant_id = r.tenant_id AND b.id = r.sale_id
      CROSS JOIN LATERAL (SELECT b.doc_ref AS ref UNION ALL SELECT k.doc_ref FROM kiot_return k WHERE k.tenant_id = b.tenant_id AND k.sale_id = b.id) d WHERE r.tenant_id = ${t}::bigint AND r.doc_ref = ${p.ref})`, -1);
    case 'transfer_in': case 'transfer_return': return conLai(tx, t, dong, sql`s.source_doc_ref = ${p.ref} AND s.reason <> 'adjust'`, -1); // còn trên đường; hàng mất đã rời đường nên không tính cặp giảm
    case 'transfer_unreceive': return cua('transfer_in', m.key);
    case 'transfer_out': return m.key.includes(':') ? cua('transfer_return', m.key) // bỏ biên bản: lấy lại đúng hàng đã quay về
      : conLai(tx, t, dong, sql`s.kho = ${m.kho} AND s.source_doc_ref IN (SELECT d.ref FROM kiot_chuyen_kho c CROSS JOIN LATERAL (SELECT c.return_of AS ref UNION ALL SELECT k.transfer_ref FROM kiot_chuyen_kho k
        WHERE k.tenant_id = c.tenant_id AND k.return_of = c.return_of) d WHERE c.tenant_id = ${t}::bigint AND c.transfer_ref = ${p.ref} AND c.return_of IS NOT NULL)`, 1); // phiếu trả: hàng đã nhận của phiếu gốc còn ở kho này
    case 'adjust_out': return m.key.startsWith('huy:') ? cua('adjust_out', dong) : [];
    case 'adjust': return !ck ? [] : m.key.startsWith('bo:') ? cua('adjust', m.key.slice(3)) : cua('transfer_in', m.key);
    default: return [];
  }
}
async function conLai(tx: Tx, t: string, dong: string, loc: ReturnType<typeof sql>, dau: 1 | -1): Promise<LotQty[]> {
  return (await sql<LotQty>`SELECT x.lot_id::text AS "lotId", (${dau}::int * sum(x.qty_base))::text AS qty FROM kiot_lot_move x JOIN kiot_stock_move s ON s.id = x.move_id
    WHERE s.tenant_id = ${t}::bigint AND ${loc} AND regexp_replace(s.source_line_key, '^.*:', '') = ${dong} GROUP BY x.lot_id HAVING ${dau}::int * sum(x.qty_base) > 0 ORDER BY min(x.id)`.execute(tx)).rows;
}

/** Đếm tồn có ghi lô: lô chưa có thì khai, rồi ghi chênh để tồn từng lô đúng bằng số đếm; lô không nằm trong lần đếm về 0. */
export async function demLo(tx: Tx, t: string, d: { kho: string; item: string; counted: string; lots: readonly CountedLot[]; ref: string; actor: string }): Promise<void> {
  const loi = checkLotCount(d.counted, d.lots);
  if (loi) throw Errors.validation({ LOT_EMPTY: 'Lô phải có số lô hoặc hạn dùng', LOT_DUPLICATE: 'Một lô chỉ đếm một lần', LOT_OVER_COUNTED: 'Tổng số đếm các lô vượt số đếm của mặt hàng' }[loi], { code: loi, item_id: d.item });
  const muon: LotQty[] = [];
  for (const l of d.lots) {
    await sql`INSERT INTO kiot_lot (tenant_id, item_id, lot_no, exp_date) VALUES (${t}::bigint, ${d.item}, ${l.lotNo}, ${l.expDate}::date) ON CONFLICT DO NOTHING`.execute(tx);
    const r = await sql<{ id: string }>`SELECT id::text FROM kiot_lot WHERE tenant_id = ${t}::bigint AND item_id = ${d.item} AND lot_no = ${l.lotNo} AND exp_date IS NOT DISTINCT FROM ${l.expDate}::date`.execute(tx);
    muon.push({ lotId: r.rows[0]!.id, qty: l.qty });
  }
  for (const x of lotCountDiff(await tonLo(tx, t, d.kho, d.item), muon)) {
    await sql`INSERT INTO kiot_lot_move (tenant_id, lot_id, item_id, kho, qty_base, how, doc_ref, created_by) VALUES (${t}::bigint, ${x.lotId}::bigint, ${d.item}, ${d.kho}, ${x.qty}::numeric, 'count', ${d.ref}, ${d.actor})`.execute(tx);
  }
}

/** Một người ghi (ADR-0010) cho đếm theo lô: hệ cũ đang ghi thì chỉ nhận lần đếm đầu kỳ (mặt hàng chưa có chuyển động nào ở kho này). */
export async function kiemGhiLo(tx: Tx, t: string, kho: string, items: readonly string[]): Promise<void> {
  const cu = await sql`SELECT 1 FROM kiot_stock_move WHERE tenant_id = ${t}::bigint AND kho = ${kho} AND item_id = ANY(${[...items]}::text[]) LIMIT 1`.execute(tx);
  if (!cu.rows.length) return;
  const { rows } = await sql<{ cn: string }>`SELECT DISTINCT chi_nhanh AS cn FROM kiot_quay WHERE tenant_id = ${t}::bigint AND kho = ${kho}`.execute(tx);
  await khoLedger(tx, t, rows.length ? rows.map((r) => ({ branch: r.cn, kho })) : [{ branch: null, kho }]);
}
