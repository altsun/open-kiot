// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 11:32 AM Johnny Chu - Chu Hoàng Anh] P4-2 — đọc đơn / phiếu trả đã lưu thành nguồn ánh xạ. Số tiền, collection_id lấy đúng cột đã lưu (migration 0209 điền cả đơn cũ), không tính lại.
import { sql } from 'kysely';
import { collectDebt } from '@open-kiot/retail-kernel';
import { Z_COLS } from '../ban-hang/bill-z.js';
import type { Tx } from '../ban-hang/nap.js';
import { toSaleDocument, toSaleReturnDocument, type LedgerPartner, type MappedDocument } from './chung-tu.js';
import { loadCashTransfer, toCashTransferDocument } from './chuyen-tien.js';
import { loadStockTransfer } from './chuyen-kho.js';
import { loadStockAdjustment } from './dieu-chinh-kho.js';
import type { LedgerScope } from './duoc-ghi.js';
import { LedgerBlockedError } from './loi.js';
import { retailCols, retailOf, type RetailCols } from './ngu-canh.js';
import { toCustomerPaymentDocument } from './thu-tien.js';
import { SHIFT_CASH_PREFIX, loadShiftCash } from './lech-ket.js';
import { loadShip, saleOfShip } from './tien-ship.js';

// [2026-12-27 04:24 PM Johnny Chu - Chu Hoàng Anh] P4-3HT — phiếu thu đã chia hình thức: phần đầu giữ mã phiếu gốc, phần sau thêm ':s<n>' (cùng đuôi với mã khoản thu)
export const pieceRef = (ref: string, n: number): string => (n === 1 ? ref : `${ref}:s${n}`);
const pieceOf = (ref: string): { ref: string; n: number } => { const m = /^(.*):s(\d+)$/.exec(ref); return m ? { ref: m[1]!, n: Number(m[2]) } : { ref, n: 1 }; };
const pieceNo = (no: string, n: number) => (n === 1 ? no : `${no.slice(0, 60)}-${n}`);

export interface DocumentRequest { docRef: string; docType: string; version: number; sourceVersion: number }
export type LoadedDocument = MappedDocument & { scope: LedgerScope };

interface Head {
  id: string; doc_no: string; quay_id: string; branch: string; business_date: string; partner_code: string; partner_name: string; partner_phone: string; before_tax: string; tax: string; total: string;
}
// [2026-12-27 02:55 PM Johnny Chu - Chu Hoàng Anh] P4-3Z — cờ lên hoá đơn đọc như lúc xem đơn, gồm dòng đã chuyển sang bill Z trước khi gửi
interface ZCols { send_tax: boolean; bill_z: boolean }
const withTax = <L extends ZCols>({ send_tax, bill_z: _z, ...l }: L) => ({ ...l, sendTax: send_tax });
const partner = (h: Head): LedgerPartner => ({ code: h.partner_code, name: h.partner_name, ...(h.partner_phone ? { phone: h.partner_phone } : {}) });
const head = (r: DocumentRequest, h: Head) => ({ docRef: r.docRef, docNo: h.doc_no, businessDate: h.business_date, version: r.version, sourceVersion: r.sourceVersion,
  branchCode: h.branch, partner: partner(h), beforeTax: h.before_tax, tax: h.tax, total: h.total });

async function sale(tx: Tx, t: string, r: DocumentRequest): Promise<LoadedDocument> {
  const h = (await sql<Head & RetailCols & { debt: string; offset: string; return_ref: string | null; qr_total: string; qr_collection_id: string }>`SELECT s.id::text, s.sale_no AS doc_no, s.quay_id::text, q.chi_nhanh AS branch, to_char(s.business_date, 'YYYY-MM-DD') AS business_date,
      s.partner_code, s.partner_name, s.partner_phone, s.debt_total::text AS debt, s.offset_total::text AS offset,
      (SELECT r.doc_ref FROM kiot_return r WHERE r.id = s.exchange_return_id AND r.tenant_id = s.tenant_id) AS return_ref, s.qr_total::text, s.qr_collection_id, s.before_tax::text, s.tax::text, s.total::text,
      ${retailCols('s')}
    FROM kiot_sale s JOIN kiot_quay q ON q.id = s.quay_id AND q.tenant_id = s.tenant_id WHERE s.tenant_id = ${t}::bigint AND s.doc_ref = ${r.docRef}`.execute(tx)).rows[0];
  if (!h) throw new LedgerBlockedError('MAP_SCHEMA', `Không có đơn ${r.docRef}`, 'docKey');
  const lines = (await sql<ZCols & { lineKey: string; sku: string; name: string; unit: string; unitQty: string; unitRatio: string; qtyBase: string; unitPriceGross: string; taxCode: string; net: string; tax: string; isGift: boolean; warehouseCode: string }>`
    SELECT line_key AS "lineKey", sku, name, unit, unit_qty::text AS "unitQty", unit_ratio::text AS "unitRatio", qty_base::text AS "qtyBase", unit_price_gross::text AS "unitPriceGross",
           tax_code AS "taxCode", net::text, tax::text, is_gift AS "isGift", kho_so AS "warehouseCode", ${Z_COLS}
      FROM kiot_sale_line l WHERE tenant_id = ${t}::bigint AND sale_id = ${h.id}::bigint ORDER BY l.id`.execute(tx)).rows.map(withTax);
  const payments = (await sql<{ method: string; amount: string; reference: string; ledgerMethod: string | null; collectionId: string; origin_id: string; paid_at: Date }>`
    SELECT method_code AS method, amount::text, reference, collection_id AS "collectionId", origin_id, created_at AS paid_at,
           (SELECT v.payment_method FROM kiot_sale_voucher v WHERE v.tenant_id = p.tenant_id AND v.sale_id = p.sale_id AND v.kind IN ('brand', 'paper') AND p.method_code = 'VOUCHER' AND v.code = p.reference) AS "ledgerMethod" -- L2-VOUCHER
      FROM kiot_sale_payment_hl p WHERE tenant_id = ${t}::bigint AND sale_id = ${h.id}::bigint ORDER BY p.id, p.n`.execute(tx)).rows;
  // [2026-12-27 12:32 PM Johnny Chu - Chu Hoàng Anh] P4-2 — phần QR chờ lúc bán luôn là công nợ mở trên phiếu bán, kể cả khi tiền đã về (qr-receipt.ts:3): nội dung phiếu bán không phụ thuộc lúc gửi. Tiền về là phiếu thu riêng.
  const received = payments.filter((p) => p.origin_id !== h.qr_collection_id || !h.qr_collection_id).map(({ paid_at, origin_id: _o, ...p }) => ({ ...p, paidAt: paid_at.toISOString() }));
  const awaiting = /[1-9]/.test(h.qr_total) ? [{ method: 'QR', amount: h.qr_total, collectionId: h.qr_collection_id, awaiting: true }] : [];
  return { scope: { quayId: h.quay_id }, ...toSaleDocument({ ...head(r, h), retail: retailOf(h), lines, debt: h.debt, offsets: h.return_ref && /[1-9]/.test(h.offset) ? [{ docRef: h.return_ref, amount: h.offset }] : [], payments: [...received, ...awaiting] }) };
}

async function saleReturn(tx: Tx, t: string, r: DocumentRequest): Promise<LoadedDocument> {
  const h = (await sql<Head & RetailCols & { sale_ref: string; refund_method: string; collection_id: string | null }>`SELECT r.id::text, r.return_no AS doc_no, r.quay_id::text, q.chi_nhanh AS branch,
      to_char(r.business_date, 'YYYY-MM-DD') AS business_date, s.partner_code, s.partner_name, s.partner_phone, r.before_tax::text, r.tax::text, r.total::text, s.doc_ref AS sale_ref, r.refund_method, r.collection_id,
      ${retailCols('r')}
    FROM kiot_return r JOIN kiot_sale s ON s.id = r.sale_id AND s.tenant_id = r.tenant_id JOIN kiot_quay q ON q.id = r.quay_id AND q.tenant_id = r.tenant_id
   WHERE r.tenant_id = ${t}::bigint AND r.doc_ref = ${r.docRef}`.execute(tx)).rows[0];
  if (!h) throw new LedgerBlockedError('MAP_SCHEMA', `Không có phiếu trả ${r.docRef}`, 'docKey');
  const lines = (await sql<ZCols & { lineKey: string; sku: string; name: string; unit: string; unitQty: string; unitRatio: string; qtyBase: string; taxCode: string; net: string; tax: string; isGift: boolean; warehouseCode?: string }>`
    SELECT b.line_key AS "lineKey", l.sku, l.name, l.unit, b.unit_qty::text AS "unitQty", l.unit_ratio::text AS "unitRatio", b.qty_base::text AS "qtyBase",
           l.tax_code AS "taxCode", b.net::text, b.tax::text, b.is_gift AS "isGift", coalesce(nullif(b.kho_so, ''), CASE WHEN b.condition = 'bad' THEN b.kho END) AS "warehouseCode", ${Z_COLS}
      FROM kiot_return_line b JOIN kiot_return r ON r.id = b.return_id JOIN kiot_sale_line l ON l.sale_id = r.sale_id AND l.line_key = b.line_key
     WHERE b.tenant_id = ${t}::bigint AND b.return_id = ${h.id}::bigint ORDER BY b.id`.execute(tx)).rows.map(withTax);
  const payments = /[1-9]/.test(h.total) ? [{ method: h.refund_method, amount: h.total, collectionId: h.collection_id }] : []; // trả toàn hàng tặng: không có tiền
  return { scope: { quayId: h.quay_id }, ...toSaleReturnDocument({ ...head(r, h), retail: retailOf(h), originalDocRef: h.sale_ref, lines, payments }) };
}

export const RECEIPT_PREFIX = 'kiot.qr_receipt:';
/** Phiếu thu của phần QR trên đơn (mã cố định theo đơn): ngày tiền về giờ VN, số = mã giao dịch ngân hàng, không có thì số đơn (qr-receipt.ts:29-44). */
async function qrReceipt(tx: Tx, t: string, r: DocumentRequest): Promise<LoadedDocument> {
  const at = pieceOf(r.docRef), saleRef = `kiot.sale:${at.ref.slice(RECEIPT_PREFIX.length)}`;
  const h = (await sql<{ sale_no: string; quay_id: string; branch: string; paid_date: string | null; code: string; name: string; phone: string; method: string; amount: string; collection_id: string; fixed: boolean; reference: string | null }>`
    SELECT s.sale_no, s.quay_id::text, q.chi_nhanh AS branch, to_char(s.qr_paid_at AT TIME ZONE 'Asia/Ho_Chi_Minh', 'YYYY-MM-DD') AS paid_date, s.partner_code AS code, s.partner_name AS name, s.partner_phone AS phone,
           p.method_code AS method, p.amount::text, p.collection_id, p.fixed, p.reference
      FROM kiot_sale s JOIN kiot_quay q ON q.id = s.quay_id AND q.tenant_id = s.tenant_id
      JOIN kiot_sale_payment_hl p ON p.sale_id = s.id AND p.tenant_id = s.tenant_id AND p.origin_id = s.qr_collection_id AND p.n = ${at.n}
     WHERE s.tenant_id = ${t}::bigint AND s.doc_ref = ${saleRef} AND s.qr_status = 'paid'`.execute(tx)).rows[0];
  if (!h?.paid_date) throw new LedgerBlockedError('MAP_SCHEMA', `Đơn ${saleRef} chưa có tiền QR về`, 'docKey');
  return { scope: { quayId: h.quay_id }, ...toCustomerPaymentDocument({ kind: 'qr', docRef: r.docRef, docNo: pieceNo((h.reference?.trim() || h.sale_no).slice(0, 64), at.n), businessDate: h.paid_date, version: r.version, sourceVersion: r.sourceVersion,
    branchCode: h.branch, partner: { code: h.code, name: h.name, ...(h.phone ? { phone: h.phone } : {}) }, method: h.method, amount: h.amount, collectionId: h.collection_id, fixed: h.fixed, allocations: [{ saleDocRef: saleRef, amount: h.amount }] }) };
}

export const DEBT_RECEIPT_PREFIX = 'kiot.debt_receipt:';
// [2026-12-27 04:07 PM Johnny Chu - Chu Hoàng Anh] P4-3TN — phiếu thu nợ tại quầy (0221); chỉ thêm; hình thức đọc bộ đang có hiệu lực (0222)
async function debtReceipt(tx: Tx, t: string, r: DocumentRequest): Promise<LoadedDocument> {
  const at = pieceOf(r.docRef);
  const h = (await sql<{ id: string; receipt_no: string; quay_id: string; branch: string; date: string; code: string; name: string; phone: string }>`
    SELECT d.id::text, d.receipt_no, d.quay_id::text, q.chi_nhanh AS branch, to_char(d.business_date, 'YYYY-MM-DD') AS date, d.partner_code AS code, d.partner_name AS name, d.partner_phone AS phone
      FROM kiot_debt_receipt d JOIN kiot_quay q ON q.id = d.quay_id AND q.tenant_id = d.tenant_id WHERE d.tenant_id = ${t}::bigint AND d.doc_ref = ${at.ref}`.execute(tx)).rows[0];
  if (!h) throw new LedgerBlockedError('MAP_SCHEMA', `Không có phiếu thu nợ ${r.docRef}`, 'docKey');
  const now = (await sql<{ method: string; amount: string; collection_id: string }>`SELECT method_code AS method, amount::text, collection_id FROM kiot_debt_receipt_hl WHERE tenant_id = ${t}::bigint AND id = ${h.id}::bigint ORDER BY n`.execute(tx)).rows, me = now[at.n - 1];
  if (!me) throw new LedgerBlockedError('MAP_SCHEMA', `Phiếu thu nợ ${h.receipt_no} không còn phần ${at.n}`, 'docKey');
  const parts = (await sql<{ ref: string; remaining: string }>`SELECT s.doc_ref AS ref, a.amount::text AS remaining FROM kiot_debt_allocation a JOIN kiot_sale s ON s.id = a.sale_id AND s.tenant_id = a.tenant_id
    WHERE a.tenant_id = ${t}::bigint AND a.receipt_id = ${h.id}::bigint ORDER BY a.id`.execute(tx)).rows;
  // chia tiếp như lúc thu: phần sau bắt đầu từ chỗ phần trước dừng (sua-hinh-thuc.ts › announce)
  const allocations = collectDebt(parts, now)[at.n - 1]!.allocations.map((a) => ({ saleDocRef: a.ref, amount: a.amount }));
  return { scope: { quayId: h.quay_id }, ...toCustomerPaymentDocument({ kind: 'debt', docRef: r.docRef, docNo: pieceNo(h.receipt_no, at.n), businessDate: h.date, version: r.version, sourceVersion: r.sourceVersion, branchCode: h.branch,
    partner: { code: h.code, name: h.name, ...(h.phone ? { phone: h.phone } : {}) }, method: me.method, amount: me.amount, collectionId: me.collection_id, allocations }) };
}

export async function loadDocument(tx: Tx, tenantId: string, r: DocumentRequest): Promise<LoadedDocument> {
  if (r.docType === 'sale') return sale(tx, tenantId, r);
  if (r.docType === 'sale_return') return saleReturn(tx, tenantId, r);
  if (r.docType === 'customer_payment' && r.docRef.startsWith(RECEIPT_PREFIX)) return qrReceipt(tx, tenantId, r);
  if (r.docType === 'customer_payment' && r.docRef.startsWith(DEBT_RECEIPT_PREFIX)) return debtReceipt(tx, tenantId, r);
  if (r.docRef.startsWith(SHIFT_CASH_PREFIX)) return loadShiftCash(tx, tenantId, r);
  if (saleOfShip(r.docRef)) return loadShip(tx, tenantId, r);
  if (r.docType === 'cash_transfer') { const p = await loadCashTransfer(tx, tenantId, r.docRef, r.sourceVersion); return { scope: { branch: p.from_code }, ...toCashTransferDocument(p, r.version) }; }
  if (r.docType === 'stock_adjustment') return loadStockAdjustment(tx, tenantId, r);
  if (r.docType === 'transfer') return loadStockTransfer(tx, tenantId, r);
  throw new LedgerBlockedError('MAP_SCHEMA', `Loại chứng từ ${r.docType} chưa có nguồn`, 'docType');
}
