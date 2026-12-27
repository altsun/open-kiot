// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 05:17 PM Johnny Chu - Chu Hoàng Anh] P5-HDDT-MC — xem trước hoá đơn của một đơn bán: dòng nào khai, số khai, người mua mặc định. Dùng cho màn xem và cho lúc phát hành.
import { sql } from 'kysely';
import { Errors } from '@bizcity/platform/core/errors';
import { getSetting } from '@bizcity/platform/core/settings';
import { buyerProblem, invoiceLine, rateOfTaxCode, reviewLine, sumAmounts, type BuyerProblem, type LineLock } from '@open-kiot/retail-kernel';
import { EINVOICE_ISSUER_KEY } from '../ban-hang/cai-dat.js';
import { money, readSale } from '../ban-hang/doc.js';
import { profiles } from '../ban-hang/ho-so-khach.js';
import type { Tx } from '../ban-hang/nap.js';
import type { Buyer, InvoiceItem } from './nha-cung-cap.js';

export type Issuer = 'none' | 'kiot' | 'accounting';
export const asIssuer = (v: unknown): Issuer => (v === 'kiot' || v === 'accounting' ? v : 'none');
export const issuerOf = async (tx: Tx, tenantId: string): Promise<Issuer> => asIssuer((await getSetting(tx as never, tenantId, EINVOICE_ISSUER_KEY)).value);

export type EinvoiceState = 'queued' | 'issued' | 'done' | 'issue_error' | 'cqt_error' | 'skipped' | 'accounting';
export interface EinvoiceRow {
  id: string; txn_id: string; state: EinvoiceState; provider: string; buyer: Buyer; skip_lines: string[]; lines: InvoiceItem[]; net: string; tax: string; gross: string;
  invoice_no: string; invoice_date: string | null; code: string; message: string; uncertain: boolean; next_step: string; task: 'issue' | 'lookup' | 'attach'; attach_no: string;
}
export const E_COLS = sql`e.id::text, e.txn_id::text, e.state, e.provider, e.buyer, e.skip_lines, e.lines, e.net::text, e.tax::text, e.gross::text, e.invoice_no, to_char(e.invoice_date, 'YYYY-MM-DD') AS invoice_date, e.code, e.message, e.uncertain, e.next_step, e.task, e.attach_no`;
export const readEinvoice = async (tx: Tx, tenantId: string, docRef: string): Promise<EinvoiceRow | null> => {
  const r = (await sql<EinvoiceRow>`
  SELECT ${E_COLS} FROM kiot_einvoice e JOIN kiot_sale s ON s.id = e.sale_id AND s.tenant_id = e.tenant_id WHERE e.tenant_id = ${tenantId}::bigint AND s.doc_ref = ${docRef} AND e.return_id IS NULL`.execute(tx)).rows[0];
  return r ? { ...r, net: money(r.net), tax: money(r.tax), gross: money(r.gross) } : null;
};

export const EMPTY_BUYER: Buyer = { tax_code: '', name: '', company: '', address: '', phone: '', email: '' };
export const problemOf = (b: Buyer): BuyerProblem | null => buyerProblem({ taxCode: b.tax_code, name: b.name, address: b.address, email: b.email });

export interface ReviewItem extends InvoiceItem { sku: string; is_gift: boolean; send: boolean; lock: LineLock | null }
export interface Review { sale: Awaited<ReturnType<typeof readSale>>; row: EinvoiceRow | null; lines: ReviewItem[]; buyer: Buyer }

/** `skip`: dòng người lập bỏ; không đưa thì lấy lựa chọn đã lưu. Mặt hàng chưa có nhóm tuổi nên chưa tự biết hàng dưới 24 tháng. */
export async function review(tx: Tx, tenantId: string, docRef: string, actor: string | null, skip?: readonly string[]): Promise<Review> {
  const sale = await readSale(tx, tenantId, docRef, actor), row = await readEinvoice(tx, tenantId, docRef);
  const skipped = new Set(skip ?? row?.skip_lines ?? []);
  const lines = sale.lines.map((l): ReviewItem => {
    const m = invoiceLine({ unitPriceGross: l.unit_price_gross, unitQty: l.qty, discountGross: l.discount_gross, taxRate: rateOfTaxCode(l.tax_code) });
    const r = reviewLine({ gross: l.gross, sendTax: l.send_tax, skipped: skipped.has(l.line_key), ...(l.is_gift ? { gift: { scope: 'order' as const } } : {}) }, false);
    return { line_key: l.line_key, sku: l.sku, name: l.name, unit: l.unit, qty: l.qty, unit_price: m.unitPrice, tax_code: l.tax_code, net: m.net, tax: m.tax, gross: m.gross, is_gift: l.is_gift, ...r };
  });
  for (const k of skip ?? []) {
    const l = lines.find((x) => x.line_key === k);
    if (!l) throw Errors.validation(`Đơn không có dòng ${k}`, { code: 'LINE_UNKNOWN', line_key: k });
    if (l.lock === 'paid') throw Errors.validation(`${l.name} đã thu tiền: phải lên hoá đơn`, { code: 'LINE_MUST_SEND', line_key: k });
  }
  return { sale, row, lines, buyer: row && Object.keys(row.buyer).length ? row.buyer : await buyerOf(tx, tenantId, sale) };
}

async function buyerOf(tx: Tx, tenantId: string, s: { partner_code: string; partner_name: string; partner_phone: string }): Promise<Buyer> {
  const p = (await sql<{ name: string; phone: string; address: string; tax_code: string; email: string }>`
    SELECT name, phone, address, tax_code, email FROM (${profiles(tenantId)}) c WHERE code = ${s.partner_code}`.execute(tx)).rows[0];
  return { ...EMPTY_BUYER, name: s.partner_name, phone: s.partner_phone, ...(p ? { name: p.name || s.partner_name, phone: p.phone, address: p.address, tax_code: p.tax_code, email: p.email } : {}) };
}

export const totalsOf = (lines: readonly InvoiceItem[]) => ({ net: sumAmounts(lines.map((l) => l.net)), tax: sumAmounts(lines.map((l) => l.tax)), gross: sumAmounts(lines.map((l) => l.gross)) });
/** Đơn không có dòng nào gửi thuế (toàn bill Z). */
export const allZ = (lines: readonly { lock: LineLock | null }[]): boolean => lines.length > 0 && lines.every((l) => l.lock === 'z');
