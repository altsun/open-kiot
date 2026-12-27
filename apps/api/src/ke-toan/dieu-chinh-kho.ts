// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 04:43 PM Johnny Chu - Chu Hoàng Anh] P4-3XK — phiếu xuất điều chỉnh và lần kiểm kê → chứng từ `stock_adjustment`. Chỉ có lượng, giá trị 0: Kế toán tính giá vốn.
//   Xuất điều chỉnh: như BH06 (open-ketoan@11cc2b1e0:modules/xuat-dieu-chinh/api/domain/phieu.ts:26-38, 152-165), lý do quyết mục đích xuất. Kiểm kê: như KHO02 (apps/api/src/phan-he/kho/kiem-ke.ts:230-251), chỉ phần chênh, không nêu mục đích.
//   Tồn đầu kỳ (lần đếm đầu của một mặt hàng) không gửi: Kế toán có cửa nhập tồn đầu riêng. Lô chỉ gửi khi người đếm ghi rõ lô (ADR-0012 §10).
import { sql } from 'kysely';
import { SCALE, fromScaled, toScaled } from '@open-kiot/retail-kernel';
import type { Tx } from '../ban-hang/nap.js';
import { loadPhieuX, type PhieuX } from '../xuat-dieu-chinh/nap.js';
import { header, parse } from './chung-tu.js';
import { mayPost } from './duoc-ghi.js';
import { enqueue } from './hang-doi.js';
import { withdraw } from './huy.js';
import { LedgerBlockedError } from './loi.js';
import type { DocumentRequest, LoadedDocument } from './nap-chung-tu.js';
import { exactNumber } from './so.js';

export const ISSUE_PREFIX = 'kiot.stock-issue:';
export const COUNT_PREFIX = 'kiot.kiem-ke:';

/** Lý do xuất của OpenPOS → mục đích xuất của Kế toán. Chép đúng bảng của Kế toán, không tự thêm: mục đích quyết tài khoản đối ứng.
 *  [2026-12-27 06:21 PM Johnny Chu - Chu Hoàng Anh] P4-3XKT — chủ dự án chốt 2026-12-27: CPMAR, XTA, XTA1.2, XTA_64113, XTA_642, XDT_642, XHH03, XDC không ánh xạ; chặn, nhập tay ở Kế toán. */
export const PURPOSE_OF_REASON: Readonly<Record<string, string>> = Object.freeze({
  XHH01: 'HUY', XHH02: 'MAT', XMKT1: 'TANG-KH', 'XTA1.4': 'TANG-KH', XSD1: 'DUNG-BH', XSD2: 'DUNG-QL', XDT_641: 'DAO-TAO', XTA3: 'THUONG-NV', XTA_64118: 'THUONG-NV', XTA2: 'NGOAI-GIAO',
});
/** Xuất kiểm kê: hàng thiếu chờ xử lý, Kế toán tự chọn lý do khi không nêu mục đích. */
const COUNT_REASON = 'XKK';

export function toStockIssueDocument(p: PhieuX, version: number): LoadedDocument {
  const purposeCode = PURPOSE_OF_REASON[p.reason_code];
  if (!purposeCode && p.reason_code !== COUNT_REASON) {
    throw new LedgerBlockedError('MAP_PURPOSE_UNKNOWN', `Lý do ${p.reason_code} (${p.reason_label}) chưa có mục đích xuất ở Kế toán: phải nhập tay phiếu này ở Kế toán, Kiot không gửi được`, 'purposeCode');
  }
  const doc = parse({ docType: 'stock_adjustment', direction: 'decrease', ...(purposeCode ? { purposeCode } : {}), reasonCode: p.reason_code,
    ...header({ docRef: p.issue_ref, docNo: p.issue_no, businessDate: p.doc_date, version, sourceVersion: 1, branchCode: p.chi_nhanh }, 'kiot.stock-issue'),
    description: `Xuất điều chỉnh ${p.issue_no} — ${p.note || p.reason_label}`.slice(0, 1000),
    lines: p.lines.map((l, i) => ({ lineKey: l.line_key, sku: l.sku, name: l.name, unit: l.base_unit, qty: exactNumber(l.qty_base, `lines[${i}].qty`, SCALE.qty), amount: 0, warehouseCode: p.kho })), totals: { total: 0 } });
  return { doc, openAmount: '0', scope: { warehouses: [{ branch: p.chi_nhanh, kho: p.kho }] } };
}

interface CountLine { item_id: string; sku: string; name: string; unit: string; delta: string; lots: { lot_no: string; exp_date: string | null; qty: string }[] }
interface Count { kho: string; date: string; branches: string[]; lines: CountLine[] }

/** Phần chênh của một lần đếm. Mặt hàng đếm lần đầu ở kho (tồn đầu kỳ) không có ở đây. */
export async function loadCount(tx: Tx, t: string, ref: string): Promise<Count | null> {
  const { rows } = await sql<CountLine & { kho: string; date: string }>`
    WITH d AS (SELECT item_id, kho, qty_base, created_at FROM kiot_stock_move WHERE tenant_id = ${t}::bigint AND source_doc_ref = ${ref} AND reason = 'adjust'),
         l AS (SELECT m.item_id, m.kho, min(m.created_at) AS created_at, jsonb_agg(jsonb_build_object('lot_no', o.lot_no, 'exp_date', o.exp_date, 'qty', m.qty_base::text) ORDER BY m.id) AS lots
                 FROM kiot_lot_move m JOIN kiot_lot o ON o.id = m.lot_id WHERE m.tenant_id = ${t}::bigint AND m.doc_ref = ${ref} AND m.how = 'count' GROUP BY m.item_id, m.kho)
    SELECT i.id AS item_id, i.code AS sku, i.name, i.uom AS unit, coalesce(d.kho, l.kho) AS kho, to_char(coalesce(d.created_at, l.created_at) AT TIME ZONE 'Asia/Ho_Chi_Minh', 'YYYY-MM-DD') AS date,
           coalesce(d.qty_base, 0)::text AS delta, coalesce(l.lots, '[]'::jsonb) AS lots
      FROM d FULL JOIN l ON l.item_id = d.item_id JOIN cc_items i ON i.tenant_id = ${t}::bigint AND i.id = coalesce(d.item_id, l.item_id)
     WHERE NOT EXISTS (SELECT 1 FROM kiot_stock_move o WHERE o.tenant_id = ${t}::bigint AND o.source_doc_ref = ${ref} AND o.item_id = i.id AND o.reason = 'opening') ORDER BY i.id`.execute(tx);
  const kho = rows[0]?.kho;
  if (!kho) return null;
  const branches = (await sql<{ cn: string }>`SELECT DISTINCT chi_nhanh AS cn FROM kiot_quay WHERE tenant_id = ${t}::bigint AND kho = ${kho} AND archived_at IS NULL AND chi_nhanh <> '' ORDER BY 1`.execute(tx)).rows.map((r) => r.cn);
  return { kho, date: rows[0]!.date, branches, lines: rows };
}
const scopeOf = (c: Count) => ({ warehouses: c.branches.length ? c.branches.map((branch) => ({ branch, kho: c.kho })) : [{ branch: null, kho: c.kho }] });
export const countNo = (ref: string): string => `KK-${ref.slice(-10)}`;

export function toStockCountDocument(ref: string, c: Count, version: number): LoadedDocument {
  if (c.branches.length !== 1) {
    throw new LedgerBlockedError(c.branches.length ? 'MAP_BRANCH_AMBIGUOUS' : 'MAP_BRANCH_MISSING', `Kho ${c.kho} ${c.branches.length ? `dùng chung cho ${c.branches.join(', ')}` : 'không gắn quầy nào'}: Kiot không biết ghi cho chi nhánh nào, lập kiểm kê ở Kế toán`, 'branchCode');
  }
  const lines = c.lines.flatMap((l) => {
    const rest = l.lots.reduce((n, x) => n - toScaled(x.qty, SCALE.qty), toScaled(l.delta, SCALE.qty)); // phần không lô
    const base = { sku: l.sku, name: l.name, unit: l.unit };
    return [...(rest === 0n ? [] : [{ ...base, qty: fromScaled(rest, SCALE.qty) }]),
      ...l.lots.map((x) => ({ ...base, qty: x.qty, ...(x.lot_no ? { lotNo: x.lot_no } : {}), ...(x.exp_date ? { expDate: x.exp_date } : {}) }))]
      .map((x, i) => ({ lineKey: i === 0 ? l.item_id : `${l.item_id}~${i + 1}`, ...x }));
  });
  const doc = parse({ docType: 'stock_adjustment', direction: 'mixed', ...header({ docRef: ref, docNo: countNo(ref), businessDate: c.date, version, sourceVersion: 1, branchCode: c.branches[0]! }, 'kiot.kiem-ke'),
    description: `Chênh lệch kiểm kê kho ${c.kho}`, lines: lines.map((l, i) => ({ ...l, qty: exactNumber(l.qty, `lines[${i}].qty`, SCALE.qty), amount: 0, warehouseCode: c.kho })), totals: { total: 0 } });
  return { doc, openAmount: '0', scope: scopeOf(c) };
}

export async function loadStockAdjustment(tx: Tx, t: string, r: DocumentRequest): Promise<LoadedDocument> {
  if (r.docRef.startsWith(ISSUE_PREFIX)) return toStockIssueDocument(await loadPhieuX(tx, t, r.docRef), r.version);
  const c = await loadCount(tx, t, r.docRef);
  if (!c) throw new LedgerBlockedError('MAP_SCHEMA', `Không có phần chênh của lần kiểm kê ${r.docRef}`, 'docKey');
  return toStockCountDocument(r.docRef, c, r.version);
}

interface IssueEvent { issue_ref: string; issue_no: string; doc_date: string; ledger?: string; cancel_reason?: string }
export async function onStockIssue(tx: Tx, t: string, e: { type: string; data: IssueEvent }, connected: boolean): Promise<void> {
  const d = e.data;
  if (e.type === 'kiot.stock-issue.cancelled') { await withdraw(tx, t, d.issue_ref, d.cancel_reason || 'Huỷ phiếu xuất điều chỉnh'); return; } // kể cả khi đang ngắt: phiếu có thể đã gửi từ trước
  if (connected) await enqueue(tx, t, { docRef: d.issue_ref, docNo: d.issue_no, docType: 'stock_adjustment', version: 1, businessDate: d.doc_date, ...(d.ledger === 'post' ? { ledger: 'post' } : { ledger: 'hold', code: 'CUTOVER_NO_POST' }) });
}

/** Sự kiện kiểm kê không mang cờ ghi sổ: xét ở trạng thái cắt chuyển lúc xếp hàng, bước gửi xét lại. */
export async function onStockCounted(tx: Tx, t: string, ref: string): Promise<void> {
  const c = await loadCount(tx, t, ref);
  if (!c) return; // chỉ có tồn đầu kỳ
  await enqueue(tx, t, { docRef: ref, docNo: countNo(ref), docType: 'stock_adjustment', version: 1, businessDate: c.date, ...((await mayPost(tx, t, scopeOf(c))) ? { ledger: 'post' } : { ledger: 'hold', code: 'CUTOVER_NO_POST' }) });
}
