// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 01:50 PM Johnny Chu - Chu Hoàng Anh] L2-Z — bill Z của đơn: kiểm lúc chốt, đọc lại từ dòng đơn, chuyển dòng 0đ sang bill Z sau khi bán (open-ketoan modules/pos/api/actions/order-move-to-z.ts).
import { sql, type RawBuilder } from 'kysely';
import { Errors } from '@bizcity/platform/core/errors';
import { assertBillZ, billZCode, giftTaxMessage, giftTaxOffenders, SCALE, splitBillZ, toScaled, type Quote } from '@open-kiot/retail-kernel';
import { GIFT_TAX_BLOCK_KEY, switchOn } from './cai-dat.js';
import type { Tx } from './nap.js';

/** Dòng đã chuyển sang bill Z sau khi bán. Dùng trong câu lệnh đọc kiot_sale_line đặt tên l. */
const moved: RawBuilder<boolean> = sql`EXISTS (SELECT 1 FROM kiot_sale_chuyen_z z WHERE z.tenant_id = l.tenant_id AND z.sale_id = l.sale_id AND z.line_key = l.line_key)`;
export const Z_COLS = sql`(l.send_tax AND NOT ${moved}) AS send_tax, (l.bill_z OR ${moved}) AS bill_z`;
export const hasZ = sql`(EXISTS (SELECT 1 FROM kiot_sale_line l WHERE l.tenant_id = kiot_sale.tenant_id AND l.sale_id = kiot_sale.id AND l.bill_z)
  OR EXISTS (SELECT 1 FROM kiot_sale_chuyen_z z WHERE z.tenant_id = kiot_sale.tenant_id AND z.sale_id = kiot_sale.id))`;

/** Mã bill Z nếu đơn có dòng đi bill Z, không thì chuỗi rỗng. */
export const zCodeOf = (saleNo: string, lines: readonly { bill_z: boolean }[]) => (lines.some((l) => l.bill_z) ? billZCode(saleNo) : '');
export const zKeys = (q: Quote) => splitBillZ(q.lines);
export const giftTaxWarnings = (lines: readonly { sku: string; name: string; qty: string; is_gift: boolean; send_tax: boolean }[]) =>
  giftTaxOffenders(lines.map((l) => ({ sku: l.sku, name: l.name, unitQty: l.qty, isGift: l.is_gift, sendTax: l.send_tax })));

/** Trước khi chốt: luật bill Z; quà dùng mã còn gửi thuế thì chặn khi cửa hàng bật chế độ chặn (mặc định chỉ cảnh báo). */
export async function checkBillZ(tx: Tx, tenantId: string, q: Quote, flagged: ReadonlySet<string>): Promise<void> {
  assertBillZ(q.lines, flagged);
  const bad = giftTaxOffenders(q.lines);
  if (bad.length && await switchOn(tx as never, tenantId, GIFT_TAX_BLOCK_KEY)) throw Errors.validation(giftTaxMessage(bad), { code: 'GIFT_TAX_SKU', items: bad });
}

// [2026-12-27 02:40 PM Johnny Chu - Chu Hoàng Anh] L2-ZSK — trả ngày bán khi dòng vừa được chuyển, để báo cho bên gửi Kế toán
/** Chuyển một dòng 0đ của đơn đã hoàn tất sang bill Z. Dòng đã ở bill Z thì không làm gì và trả null. */
export async function moveLineToZ(tx: Tx, tenantId: string, docRef: string, lineKey: string, by: { id: string; name: string }): Promise<{ businessDate: string } | null> {
  const s = (await sql<{ id: string; sale_no: string; sale_status: string; business_date: string }>`SELECT id::text, sale_no, sale_status, to_char(business_date, 'YYYY-MM-DD') AS business_date FROM kiot_sale WHERE tenant_id = ${tenantId}::bigint AND doc_ref = ${docRef} FOR UPDATE`.execute(tx)).rows[0];
  if (!s) throw Errors.notFound(`đơn bán ${docRef}`);
  if (s.sale_status === 'voided' || s.sale_status === 'awaiting_payment') {
    throw Errors.conflict(s.sale_status === 'voided' ? `Đơn ${s.sale_no} đã huỷ` : `Đơn ${s.sale_no} đang chờ tiền: xong rồi mới chuyển sang bill Z`, { code: 'SALE_NOT_COMPLETED', status: s.sale_status });
  }
  const l = (await sql<{ gross: string; bill_z: boolean }>`SELECT l.gross::text, ${Z_COLS} FROM kiot_sale_line l
    WHERE l.tenant_id = ${tenantId}::bigint AND l.sale_id = ${s.id}::bigint AND l.line_key = ${lineKey}`.execute(tx)).rows[0];
  if (!l) throw Errors.notFound(`dòng ${lineKey} của đơn ${s.sale_no}`);
  if (l.bill_z) return null;
  if (toScaled(l.gross, SCALE.money) !== 0n) throw Errors.conflict('Chỉ chuyển được dòng 0đ sang bill Z: dòng đã thu tiền phải lên hoá đơn', { code: 'BILLZ_ONLY_FREE', line_key: lineKey });
  await sql`INSERT INTO kiot_sale_chuyen_z (tenant_id, sale_id, line_key, created_by, created_by_name)
    VALUES (${tenantId}::bigint, ${s.id}::bigint, ${lineKey}, ${by.id}, ${by.name.slice(0, 200)})`.execute(tx);
  return { businessDate: s.business_date };
}
