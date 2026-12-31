// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 11:04 AM Johnny Chu - Chu Hoàng Anh] L2-DOC — truy vấn chỉ đọc cho màn bán: tìm hàng ở quầy, danh sách đơn theo con trỏ, một đơn đầy đủ, quầy của người gọi.
import { sql } from 'kysely';
import { Errors } from '@bizcity/platform/core/errors';
import { offlineOf } from '../ban-mat-mang/cho-duyet.js';
import { fromScaled, SCALE, toScaled, type UseBundle, sumAmounts } from '@open-kiot/retail-kernel';
import { giftTaxWarnings, hasZ, Z_COLS, zCodeOf } from './bill-z.js';
import { collectedOf, collectionsOf, paymentEditsOf } from './cong-no.js'; // L2-TNO
import { saleLoyalty } from '../diem/ghi-doi-diem.js';
import { saleVouchers } from '../voucher/tren-don.js';
import { viewBundles } from './khuyen-mai.js';
import { readShortfalls } from './tang-thieu.js';
import { fold, folded } from './bo-dau.js';
import { assertCounterStaff, type Tx } from './nap.js';
import { shipOf } from './tien-ship.js'; // L2-SHIP
import { noLike, printedNoOf } from './so-phieu.js';

export const money = (v: string) => fromScaled(toScaled(v, SCALE.money), SCALE.money);
export const qty = (v: string) => fromScaled(toScaled(v, SCALE.qty), SCALE.qty);
/** Chuỗi người dùng gõ ⇒ mẫu ILIKE "chứa", ký tự đại diện coi là chữ thường. */
const like = (q: string) => `%${q.replace(/[\\%_]/g, '\\$&')}%`;

/** Quầy để XEM (đơn cũ của quầy đang tắt bán vẫn xem được); quầy đã lưu trữ ⇒ 404; người ngoài danh sách đứng quầy ⇒ 403. */
export async function counterForRead(tx: Tx, tenantId: string, code: string, actor: string): Promise<{ id: string; code: string }> {
  const { rows } = await sql<{ id: string; code: string }>`SELECT id::text, code FROM kiot_quay
    WHERE tenant_id = ${tenantId}::bigint AND code = ${code} AND archived_at IS NULL`.execute(tx);
  if (!rows[0]) throw Errors.notFound(`quầy ${code}`);
  await assertCounterStaff(tx, tenantId, code, actor);
  return rows[0];
}

export interface ItemHit { id: string; exact: boolean; barcodes: string[]; qty: string; /** Có khi chữ tìm là mã vạch dán theo lô; tồn của lô ở kho đang bán. */ lot?: { lot_no: string; exp_date: string | null; qty: string } | null }
// [2026-12-27 09:36 PM Johnny Chu - Chu Hoàng Anh] L4-DANH-MUC — thứ tự của open-pos@104b3075:react/src/features/catalog/searchCatalog.ts; tên so từng từ, bỏ dấu; một ô mã vạch ghi nhiều mã cách nhau "/" thì mã nào cũng quét được
/** Mặt hàng khớp chuỗi tìm: mã vạch / SKU trùng tuyệt đối đứng đầu, rồi mã bắt đầu bằng, rồi tên đủ mọi từ (tên bắt đầu bằng từ đầu trước), sau cùng là chứa trong mã. */
export async function findItems(tx: Tx, tenantId: string, kho: string, q: string, limit: number, xuatDc = false): Promise<ItemHit[]> {
  const p = like(q), words = fold(q).split(/\s+/).filter(Boolean), names = words.map(like), ten = folded(sql`i.name`);
  return (await sql<ItemHit>`
    WITH m AS (
      SELECT i.id, i.code,
             ${ten} AS ten, ${ten} LIKE ${like(words[0] ?? '').slice(1)} AS dau,
             upper(i.code) = upper(${q}) OR EXISTS (SELECT 1 FROM cc_item_codes c WHERE c.tenant_id = i.tenant_id AND c.item_id = i.id AND c.kind IN ('sku', 'barcode')
               AND c.valid_to IS NULL AND ${q} = ANY(string_to_array(c.code, '/'))) OR v.id IS NOT NULL AS exact, v.id AS vach
        FROM cc_items i LEFT JOIN kiot_ma_vach_lo v ON v.tenant_id = i.tenant_id AND v.item_id = i.id AND v.ma = ${q} AND v.dang_dung
       WHERE i.tenant_id = ${tenantId}::bigint AND i.status <> 'retired'
         AND (NOT ${xuatDc}::boolean OR NOT EXISTS (SELECT 1 FROM kiot_hang_ban h WHERE h.tenant_id = i.tenant_id AND h.item_id = i.id AND NOT h.cho_xuat_dc AND NOT h.khong_ban))
         AND (${ten} LIKE ALL (${names}::text[]) OR i.code ILIKE ${p} OR EXISTS (SELECT 1 FROM cc_item_codes c WHERE c.tenant_id = i.tenant_id AND c.item_id = i.id
               AND c.kind IN ('barcode', 'alias') AND c.valid_to IS NULL AND c.code ILIKE ${p}) OR v.id IS NOT NULL))
    SELECT m.id, m.exact, coalesce(b.qty_base, 0)::text AS qty,
           ARRAY(SELECT c.code FROM cc_item_codes c WHERE c.tenant_id = ${tenantId}::bigint AND c.item_id = m.id AND c.kind = 'barcode' AND c.valid_to IS NULL ORDER BY c.id) AS barcodes,
           (SELECT json_build_object('lot_no', v.so_lo, 'exp_date', to_char(v.han, 'YYYY-MM-DD'), 'qty', coalesce((SELECT sum(x.qty_base) FROM kiot_lot l JOIN kiot_lot_move x ON x.tenant_id = l.tenant_id AND x.lot_id = l.id
              WHERE l.tenant_id = v.tenant_id AND l.item_id = v.item_id AND upper(l.lot_no) = upper(v.so_lo) AND l.exp_date IS NOT DISTINCT FROM v.han AND x.kho = ${kho}), 0)::text) FROM kiot_ma_vach_lo v WHERE v.id = m.vach) AS lot
      FROM m LEFT JOIN kiot_stock_balance b ON b.tenant_id = ${tenantId}::bigint AND b.item_id = m.id AND b.kho = ${kho}
     ORDER BY m.exact DESC, (m.code ILIKE ${p.slice(1)}) DESC, m.dau DESC, m.ten, m.id LIMIT ${limit}`.execute(tx)).rows;
}

/** Các mặt hàng đã nằm trong giỏ, đúng mã; hàng đã ngừng bán thì không trả về. */
export async function itemsById(tx: Tx, tenantId: string, kho: string, ids: readonly string[]): Promise<ItemHit[]> {
  return (await sql<ItemHit>`
    SELECT i.id, true AS exact, coalesce(b.qty_base, 0)::text AS qty,
           ARRAY(SELECT c.code FROM cc_item_codes c WHERE c.tenant_id = i.tenant_id AND c.item_id = i.id AND c.kind = 'barcode' AND c.valid_to IS NULL ORDER BY c.id) AS barcodes
      FROM cc_items i LEFT JOIN kiot_stock_balance b ON b.tenant_id = i.tenant_id AND b.item_id = i.id AND b.kho = ${kho}
     WHERE i.tenant_id = ${tenantId}::bigint AND i.status <> 'retired' AND i.id = ANY(string_to_array(${ids.join(',')}, ',')) ORDER BY i.id`.execute(tx)).rows;
}

export interface SaleListRow {
  id: string; sale_id: string; sale_no: string; printed_no: string; business_date: string; partner_name: string; total: string; payment_status: string; sale_status: string; accounting_status: string;
  // [2026-12-27 12:17 PM Johnny Chu - Chu Hoàng Anh] L2-DS — cột của màn Đơn hàng (open-pos orders/orderRows.ts:52-76)
  partner_phone: string; payments: { method: string; amount: string }[]; paid_total: string; debt: string; offset: string; qr_waiting: string; items: string; created_at: Date; created_by_name: string;
  note: string; source_code: string; source_name: string; // L2-NB
  z_code: string; // L2-Z
  debt_collected: string; debt_remaining: string; // L2-TNO
  print_count: number; // L2-DON-VIEC
}
// [2026-12-27 03:18 PM Johnny Chu - Chu Hoàng Anh] L2-DL — điều kiện lọc dùng chung cho danh sách và dòng tổng
interface SaleFilter { from: string; to: string; q: string; status?: string; source?: string; /** L2-DON-VIEC: đã in bill chưa */ printed?: 'yes' | 'no' }
const saleFilter = (tenantId: string, quayId: string, f: SaleFilter) => { const p = like(f.q); return sql`tenant_id = ${tenantId}::bigint AND quay_id = ${quayId}::bigint AND business_date BETWEEN ${f.from}::date AND ${f.to}::date
       AND (${f.q} = '' OR ${noLike('kiot_sale', p)} OR partner_name ILIKE ${p} OR partner_code ILIKE ${p})
       AND (${f.printed ?? null}::text IS NULL OR (${f.printed ?? null}::text = 'yes') = EXISTS (SELECT 1 FROM kiot_sale_in_bill b WHERE b.tenant_id = kiot_sale.tenant_id AND b.sale_id = kiot_sale.id))
       AND (${f.source ?? null}::text IS NULL OR source_code = ${f.source ?? null})
       AND (${f.status ?? null}::text IS NULL OR ${f.status ?? null}::text = CASE sale_status WHEN 'awaiting_payment' THEN 'awaiting_payment' WHEN 'voided' THEN 'cancelled' ELSE 'completed' END)`; };
/** Số đơn khớp bộ lọc và tổng tiền các đơn hoàn tất trong đó (đơn chờ tiền, đơn đã huỷ không cộng), không theo trang. */
export async function saleTotals(tx: Tx, tenantId: string, quayId: string, f: SaleFilter): Promise<{ total: number; sum_total: string }> {
  const r = (await sql<{ n: number; s: string }>`SELECT count(*)::int AS n, coalesce(sum(total) FILTER (WHERE sale_status NOT IN ('awaiting_payment', 'voided')), 0)::text AS s FROM kiot_sale
    WHERE ${saleFilter(tenantId, quayId, f)}`.execute(tx)).rows[0]!;
  return { total: r.n, sum_total: money(r.s) };
}

// [2026-12-27 11:24 AM Johnny Chu - Chu Hoàng Anh] L-85 (sổ lỗi open-silk) — sắp theo cột của bảng, không theo tên đầu ra: `id::text` ở SELECT che cột số, "9" đứng trước "10" và trang sau sót đơn
/** Đơn của một quầy, mới nhất trước; con trỏ là mốc id nên đơn mới chen vào không làm lặp / sót trang sau. Lấy dư một dòng để biết còn trang. */
export async function listSales(tx: Tx, tenantId: string, quayId: string, f: SaleFilter & { cursor?: string; limit: number }): Promise<SaleListRow[]> {
  return (await sql<SaleListRow>`
    SELECT id::text, doc_ref AS sale_id, sale_no, ${printedNoOf('kiot_sale')} AS printed_no, to_char(business_date, 'YYYY-MM-DD') AS business_date, partner_name, total::text, payment_status, sale_status, accounting_status, partner_phone, created_at, created_by_name, note, source_code, source_name, CASE WHEN ${hasZ} THEN sale_no || 'Z' ELSE '' END AS z_code,
           coalesce((SELECT json_agg(json_build_object('method', p.method_code, 'amount', p.amount::text) ORDER BY p.id, p.n) FROM kiot_sale_payment_hl p
                      WHERE p.tenant_id = kiot_sale.tenant_id AND p.sale_id = kiot_sale.id), '[]'::json) AS payments,
           CASE WHEN sale_status = 'voided' THEN 0 ELSE paid_total END::text AS paid_total, CASE WHEN sale_status = 'voided' THEN 0 ELSE debt_total END::text AS debt,
           ${collectedOf('kiot_sale')}::text AS debt_collected, CASE WHEN sale_status = 'voided' THEN 0 ELSE debt_total - ${collectedOf('kiot_sale')} END::text AS debt_remaining, offset_total::text AS "offset",
           CASE WHEN qr_status = 'waiting' THEN qr_total ELSE 0 END::text AS qr_waiting,
           (SELECT coalesce(sum(l.unit_qty), 0)::text FROM kiot_sale_line l WHERE l.tenant_id = kiot_sale.tenant_id AND l.sale_id = kiot_sale.id) AS items,
           (SELECT count(*)::int FROM kiot_sale_in_bill b WHERE b.tenant_id = kiot_sale.tenant_id AND b.sale_id = kiot_sale.id) AS print_count
      FROM kiot_sale
     WHERE ${saleFilter(tenantId, quayId, f)} AND (${f.cursor ?? null}::bigint IS NULL OR id < ${f.cursor ?? null}::bigint)
     ORDER BY kiot_sale.id DESC LIMIT ${f.limit + 1}`.execute(tx)).rows;
}

/** Chi nhánh của quầy đã bán đơn này — kể cả quầy đã lưu trữ, để đơn cũ không lọt phạm vi. Đơn không có ⇒ null, handler báo 404. */
export async function saleBranch(tx: Tx, tenantId: string, docRef: string): Promise<string | null> {
  const { rows } = await sql<{ chi_nhanh: string }>`SELECT q.chi_nhanh FROM kiot_sale s JOIN kiot_quay q ON q.id = s.quay_id AND q.tenant_id = s.tenant_id
    WHERE s.tenant_id = ${tenantId}::bigint AND s.doc_ref = ${docRef}`.execute(tx);
  return rows[0]?.chi_nhanh || null;
}

interface HeadRow {
  id: string; sale_no: string; quay: string; business_date: string; version: number; before_tax: string; tax: string; total: string; paid_total: string; debt_total: string; offset_total: string; exchange_return_no: string | null; partner_phone: string;
  payment_status: string; accounting_status: string; partner_code: string; partner_name: string; created_by: string; created_by_name: string; created_at: Date;
  points_earned: string; sale_status: string; note: string; source_code: string; source_name: string; void_reason: string; returned_total: string; qr_status: string; qr_total: string; qr_expires_at: Date | null; qr_paid_at: Date | null; qr_source: string; qr_ref: string | null;
}
/** Một đơn đọc lại từ sổ bán, cùng hình với biên nhận lúc xác nhận + khách, người bán, chuyển động kho. */
export async function readSale(tx: Tx, tenantId: string, docRef: string, actor: string | null) {
  const h = (await sql<HeadRow>`
    SELECT s.id::text, s.sale_no, q.code AS quay, to_char(s.business_date, 'YYYY-MM-DD') AS business_date, s.version, s.before_tax::text, s.tax::text, s.total::text,
           s.paid_total::text, s.debt_total::text, s.offset_total::text, (SELECT r.return_no FROM kiot_return r WHERE r.id = s.exchange_return_id AND r.tenant_id = s.tenant_id) AS exchange_return_no, s.partner_phone, s.payment_status, s.accounting_status, s.partner_code, s.partner_name, s.created_by, s.created_by_name, s.created_at,
           (SELECT coalesce(sum(e.points), 0)::text FROM kiot_point_entry e WHERE e.tenant_id = s.tenant_id AND e.sale_id = s.id AND e.kind = 'earn') AS points_earned, s.sale_status, s.note, s.source_code, s.source_name, s.void_reason, s.qr_status, s.qr_total::text, s.qr_expires_at, s.qr_paid_at, s.qr_source,
           (SELECT coalesce(sum(r.total), 0)::text FROM kiot_return r WHERE r.tenant_id = s.tenant_id AND r.sale_id = s.id) AS returned_total,
           (SELECT p.reference FROM kiot_sale_payment p WHERE p.tenant_id = s.tenant_id AND p.sale_id = s.id AND p.collection_id = s.qr_collection_id) AS qr_ref
      FROM kiot_sale s JOIN kiot_quay q ON q.id = s.quay_id AND q.tenant_id = s.tenant_id
     WHERE s.tenant_id = ${tenantId}::bigint AND s.doc_ref = ${docRef}`.execute(tx)).rows[0];
  if (!h) throw Errors.notFound(`đơn bán ${docRef}`);
  if (actor !== null) await assertCounterStaff(tx, tenantId, h.quay, actor); // null: khoá máy báo có, không đứng quầy
  const lines = (await sql<Record<'line_key' | 'item_id' | 'sku' | 'name' | 'unit' | 'unit_ratio' | 'qty' | 'qty_base' | 'unit_price_gross' | 'discount_gross' | 'tax_code' | 'gross' | 'net' | 'tax', string> & { is_gift: boolean; send_tax: boolean; bill_z: boolean }>`
    SELECT line_key, item_id, sku, name, unit, unit_ratio::text, unit_qty::text AS qty, qty_base::text, unit_price_gross::text, discount_gross::text, tax_code, gross::text, net::text, tax::text, is_gift, ${Z_COLS}
      FROM kiot_sale_line l WHERE tenant_id = ${tenantId}::bigint AND sale_id = ${h.id}::bigint ORDER BY id`.execute(tx)).rows;
  const pays = (await sql<{ method: string; amount: string; tendered: string | null; change: string; collection_id: string; origin_id: string; voucher: { name: string; count: number; denomination: string } | null }>`
    SELECT method_code AS method, amount::text, tendered::text, (coalesce(tendered, amount) - amount)::text AS change, collection_id, origin_id,
           (SELECT json_build_object('name', v.name, 'count', v.sheets, 'denomination', trunc(v.amount / v.sheets)::text) FROM kiot_sale_voucher v WHERE v.tenant_id = p.tenant_id AND v.sale_id = p.sale_id AND v.kind = 'paper' AND v.code = p.reference AND NOT p.fixed) AS voucher
      FROM kiot_sale_payment_hl p WHERE tenant_id = ${tenantId}::bigint AND sale_id = ${h.id}::bigint ORDER BY id, n`.execute(tx)).rows;
  const moves = (await sql<{ line_key: string; item_id: string; kho: string; qty_base: string }>`
    SELECT source_line_key AS line_key, item_id, kho, qty_base::text FROM kiot_stock_move
     WHERE tenant_id = ${tenantId}::bigint AND source_doc_ref = ${docRef} ORDER BY id`.execute(tx)).rows;
  // [2026-12-27 01:10 PM Johnny Chu - Chu Hoàng Anh] L2-KM2 — chương trình khuyến mại đã dùng ở từng dòng
  const promos = (await sql<{ line_key: string; program_id: string; code: string; name: string; via_coupon: boolean; discount: string; gift: boolean; bundles: UseBundle[] }>`
    SELECT line_key, program_id, program_code AS code, program_name AS name, via_coupon, discount::text, gift_key <> '' AS gift, bundles FROM kiot_sale_khuyen_mai
     WHERE tenant_id = ${tenantId}::bigint AND sale_id = ${h.id}::bigint ORDER BY kiot_sale_khuyen_mai.id`.execute(tx)).rows;
  // [2026-12-28 01:53 AM Johnny Chu - Chu Hoàng Anh] L3-BAN-CHUONG-TRINH — open-pos react/packages/pos-core/src/promo/policyRefs.ts:21-45: mỗi chương trình một lần, theo thứ tự gặp; đơn cũ chưa chụp bản thì không có
  const refs = (await sql<{ key: string; version: number; hash: string }>`SELECT program_code AS key, program_version AS version, program_hash AS hash FROM kiot_sale_khuyen_mai
     WHERE tenant_id = ${tenantId}::bigint AND sale_id = ${h.id}::bigint AND program_version IS NOT NULL GROUP BY program_id, 1, 2, 3 ORDER BY min(id)`.execute(tx)).rows;
  const collections = await collectionsOf(tx, tenantId, h.id), collected = sumAmounts(collections.map((c) => money(c.amount)));
  const { ship, change: shipChange } = await shipOf(tx, tenantId, h.id), change = pays.reduce((s, p) => s + toScaled(p.change, SCALE.money), toScaled(shipChange, SCALE.money));
  return {
    sale_id: docRef, sale_no: h.sale_no, business_date: h.business_date, quay: h.quay, version: h.version,
    lines: lines.map(({ unit_ratio: _r, ...l }) => ({ ...l, qty: qty(l.qty), qty_base: qty(l.qty_base), unit_price_gross: money(l.unit_price_gross), discount_gross: money(l.discount_gross),
      gross: money(l.gross), net: money(l.net), tax: money(l.tax) })),
    z_code: zCodeOf(h.sale_no, lines), gift_tax_warnings: giftTaxWarnings(lines),
    points_earned: money(h.points_earned), loyalty: await saleLoyalty(tx, tenantId, docRef), vouchers: await saleVouchers(tx, tenantId, docRef),
    policy_refs: refs, gift_shortfalls: await readShortfalls(tx, tenantId, h.id), promotions: promos.map(({ bundles: _b, ...p }) => ({ ...p, discount: money(p.discount) })),
    bundles: viewBundles(lines.map((l) => ({ lineKey: l.line_key, unitQty: l.qty, unitRatio: l.unit_ratio, unitPriceGross: l.unit_price_gross, total: l.gross })), promos.map((p) => ({ lineKey: p.line_key, programId: p.program_id, bundles: p.bundles }))), note: h.note, source_code: h.source_code, source_name: h.source_name,
    totals: { before_tax: money(h.before_tax), tax: money(h.tax), total: money(h.total) },
    paid_total: money(h.paid_total), debt: money(h.debt_total), offset: money(h.offset_total), returned_total: money(h.returned_total), debt_collected: collected,
    debt_remaining: h.sale_status === 'voided' ? '0' : fromScaled(toScaled(h.debt_total, SCALE.money) - toScaled(collected, SCALE.money), SCALE.money), change: fromScaled(change, SCALE.money), payment_status: h.payment_status, sale_status: h.sale_status, accounting_status: h.accounting_status,
    qr: h.qr_status === '' ? null : { amount: money(h.qr_total), status: h.qr_status, expires_at: h.qr_expires_at!.toISOString(), paid_at: h.qr_paid_at?.toISOString() ?? null, source: h.qr_source, payment_ref: h.qr_ref ?? '' },
    payments: pays.map((p) => ({ method: p.method, amount: money(p.amount), tendered: p.tendered === null ? null : money(p.tendered), collection_id: p.collection_id, origin_id: p.origin_id, ...(p.voucher ? { voucher: p.voucher } : {}) })), ship,
    payment_edits: await paymentEditsOf(tx, tenantId, h.id),
    collections: collections.map((c) => ({ ...c, amount: money(c.amount), created_at: c.created_at.toISOString() })),
    partner_code: h.partner_code, partner_name: h.partner_name, partner_phone: h.partner_phone, exchange_return_no: h.exchange_return_no, offline: await offlineOf(tx, tenantId, h.id), void_reason: h.void_reason, created_by: h.created_by, created_by_name: h.created_by_name, created_at: h.created_at.toISOString(),
    moves: moves.map((m) => ({ ...m, qty_base: qty(m.qty_base) })),
  };
}

/** Quầy đang bán mà người gọi đứng được: chưa gán ai hoặc có tên mình; trong phạm vi chi nhánh (quầy chưa khai chi nhánh: lõi không so, như báo giá). */
export async function countersOf(tx: Tx, tenantId: string, actor: string, scope: readonly string[] | null): Promise<{ code: string; name: string; kho: string }[]> {
  return (await sql<{ code: string; name: string; kho: string }>`
    SELECT q.code, q.name, q.kho FROM kiot_quay q
     WHERE q.tenant_id = ${tenantId}::bigint AND q.archived_at IS NULL AND q.cho_phep_ban
       AND (${scope === null} OR q.chi_nhanh = '' OR q.chi_nhanh = ANY(${[...(scope ?? [])]}::text[]))
       AND (NOT EXISTS (SELECT 1 FROM kiot_quay_nguoi n WHERE n.tenant_id = q.tenant_id AND n.quay = q.code AND n.archived_at IS NULL)
            OR EXISTS (SELECT 1 FROM kiot_quay_nguoi n WHERE n.tenant_id = q.tenant_id AND n.quay = q.code AND n.archived_at IS NULL AND n.nguoi = ${actor}))
     ORDER BY q.code`.execute(tx)).rows;
}
