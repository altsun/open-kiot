// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-28 02:20 AM Johnny Chu - Chu Hoàng Anh] L3-SHIP-KT — tiền ship thu hộ sang Kế toán (NT-BH-111), theo open-ketoan@e387cf7f4:modules/pos/api/ship-collect.ts:20-73: mỗi hình thức một phiếu thu tiền khách
//   (Nợ 111 / 112, Có 131), rồi một phiếu kế toán lý do POS-SHIP-THU-HO chuyển sang tiền giữ hộ bên giao (Nợ 1311 / Có 33888). Không vào doanh thu, không lên hoá đơn.
//   Khác pos: pos nộp cả hai ngay lúc bán; Kiot xếp hàng, phiếu thu đi sau đơn và phiếu kế toán đi sau mọi phiếu thu, nên không chuyển khoản chưa thu.
import { sql } from 'kysely';
import { SCALE, fromScaled, toScaled } from '@open-kiot/retail-kernel';
import type { Tx } from '../ban-hang/nap.js';
import { RETAIL_PARTNER_CODE, header, parse, type LedgerPartner } from './chung-tu.js';
import { enqueue, type NewDelivery } from './hang-doi.js';
import { LedgerBlockedError } from './loi.js';
import type { DocumentRequest, LoadedDocument } from './nap-chung-tu.js';
import { exactNumber } from './so.js';
import { toCustomerPaymentDocument } from './thu-tien.js';

/** `kiot.ship_receipt:<ULID đơn>:<n>`: phiếu thu của khoản ship thứ n. */
export const SHIP_RECEIPT_PREFIX = 'kiot.ship_receipt:';
/** `kiot.ship_journal:<ULID đơn>`: phiếu kế toán chuyển sang tiền giữ hộ. */
export const SHIP_JOURNAL_PREFIX = 'kiot.ship_journal:';
export const SHIP_REASON = 'POS-SHIP-THU-HO';
const RETAIL_PARTNER: LedgerPartner = { code: RETAIL_PARTNER_CODE, name: 'Khách lẻ' };
const SALE = 'kiot.sale:';

/** Đơn của một chứng từ tiền ship; chứng từ khác ⇒ null. */
export function saleOfShip(ref: string): string | null {
  const p = [SHIP_RECEIPT_PREFIX, SHIP_JOURNAL_PREFIX].find((x) => ref.startsWith(x));
  return p ? SALE + ref.slice(p.length).split(':')[0] : null;
}

interface ShipHead { sale_no: string; quay_id: string; branch: string; date: string; code: string; name: string; phone: string; parts: { seq: number; method: string; amount: string }[] }
async function shipHead(tx: Tx, t: string, saleRef: string): Promise<ShipHead | undefined> {
  return (await sql<ShipHead>`SELECT s.sale_no, s.quay_id::text, q.chi_nhanh AS branch, to_char(s.business_date, 'YYYY-MM-DD') AS date, s.partner_code AS code, s.partner_name AS name, s.partner_phone AS phone, p.parts
    FROM kiot_sale s JOIN kiot_quay q ON q.id = s.quay_id AND q.tenant_id = s.tenant_id
    JOIN LATERAL (SELECT jsonb_agg(jsonb_build_object('seq', h.seq, 'method', h.method_code, 'amount', h.amount::text) ORDER BY h.seq) AS parts FROM kiot_sale_ship h WHERE h.tenant_id = s.tenant_id AND h.sale_id = s.id) p ON p.parts IS NOT NULL
   WHERE s.tenant_id = ${t}::bigint AND s.doc_ref = ${saleRef}`.execute(tx)).rows[0];
}
const receiptRef = (saleRef: string, seq: number) => `${SHIP_RECEIPT_PREFIX}${saleRef.slice(SALE.length)}:${seq}`;
const receiptNo = (h: ShipHead, seq: number) => `${h.sale_no}-SH${h.parts.length > 1 ? `-${seq}` : ''}`;
const journalNo = (h: ShipHead) => `${h.sale_no}-SHK`;
const totalOf = (h: ShipHead) => fromScaled(h.parts.reduce((n, p) => n + toScaled(p.amount, SCALE.money), 0n), SCALE.money);

/** Các chứng từ tiền ship của đơn; đơn không có tiền ship ⇒ rỗng. */
export async function shipRefs(tx: Tx, t: string, saleRef: string): Promise<string[]> {
  const h = await shipHead(tx, t, saleRef);
  return h ? [...h.parts.map((p) => receiptRef(saleRef, p.seq)), saleRef.replace(SALE, SHIP_JOURNAL_PREFIX)] : [];
}

/** Xếp hàng cùng số phận với đơn: đơn giữ lại thì tiền ship cũng giữ lại. */
export async function enqueueShip(tx: Tx, t: string, saleRef: string, d: Pick<NewDelivery, 'sourceVersion' | 'businessDate' | 'ledger' | 'code'>): Promise<void> {
  const h = await shipHead(tx, t, saleRef);
  if (!h) return;
  const receipts = h.parts.map((p) => ({ ref: receiptRef(saleRef, p.seq), no: receiptNo(h, p.seq) }));
  for (const r of receipts) await enqueue(tx, t, { ...d, version: 1, docRef: r.ref, docNo: r.no, docType: 'customer_payment', dependsOn: [saleRef] });
  await enqueue(tx, t, { ...d, version: 1, docRef: saleRef.replace(SALE, SHIP_JOURNAL_PREFIX), docNo: journalNo(h), docType: 'manual_journal', dependsOn: receipts.map((r) => r.ref) });
}

export async function loadShip(tx: Tx, t: string, r: DocumentRequest): Promise<LoadedDocument> {
  const saleRef = saleOfShip(r.docRef)!, h = await shipHead(tx, t, saleRef);
  if (!h) throw new LedgerBlockedError('MAP_SCHEMA', `Đơn ${saleRef} không có tiền ship`, 'docKey');
  const partner: LedgerPartner = h.code && h.code !== RETAIL_PARTNER_CODE ? { code: h.code, name: h.name, ...(h.phone ? { phone: h.phone } : {}) } : RETAIL_PARTNER;
  const base = { docRef: r.docRef, businessDate: h.date, version: r.version, sourceVersion: r.sourceVersion, branchCode: h.branch, partner }, scope = { quayId: h.quay_id };
  if (r.docRef.startsWith(SHIP_RECEIPT_PREFIX)) {
    const p = h.parts.find((x) => receiptRef(saleRef, x.seq) === r.docRef);
    if (!p) throw new LedgerBlockedError('MAP_SCHEMA', `Không có khoản ship ${r.docRef}`, 'docKey');
    return { scope, ...toCustomerPaymentDocument({ ...base, kind: 'ship', docNo: receiptNo(h, p.seq), method: p.method, amount: p.amount, allocations: [], description: `Tiền ship thu hộ đơn ${h.sale_no}` }) };
  }
  const description = `Tiền ship thu hộ đơn ${h.sale_no} — giữ hộ bên ship`, amount = exactNumber(totalOf(h), 'totals.total');
  // 1311 và 33888 theo dõi đối tượng, phiếu kế toán không tự gán khách lẻ như phiếu thu ⇒ luôn nêu đối tượng
  return { scope, openAmount: '0', doc: parse({ docType: 'manual_journal', ...header({ ...base, docNo: journalNo(h) }, 'kiot.ship_journal'), partner, description,
    lines: [{ lineKey: '1', reasonCode: SHIP_REASON, amount, partnerCode: partner.code, description }], totals: { total: amount } }) };
}
