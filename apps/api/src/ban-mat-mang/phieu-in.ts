// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-28 10:53 PM Johnny Chu - Chu Hoàng Anh] P-OFF-MAY-CHU — dựng đơn đúng như phiếu máy bán đã in và đã thu, dùng khi kết quả tính lại khác: tiền không đổi, chỉ tách thuế theo mã thuế của máy chủ.
import { sql } from 'kysely';
import { AppError } from '@bizcity/platform/core/errors';
import { DecimalError, fromScaled, priceLine, rateOfTaxCode, SaleRuleError, settlePayments, sumLines, toScaled, type Quote, type QuotedLine, type Settlement } from '@open-kiot/retail-kernel';
import type { StoredUse } from '../ban-hang/khuyen-mai.js';
import type { ItemHead, Tx } from '../ban-hang/nap.js';
import { mainItemsOf, type ProgramRow } from '../khuyen-mai/nap.js';
import type { SubmitIn } from './khuon.js';

/** Lỗi làm máy bán giữ đơn lại để xử lý tay rồi gửi tiếp đơn sau. */
export const hold = (code: string, message: string, status = 400, more: object = {}): AppError =>
  new AppError(status === 404 ? 'NOT_FOUND' : status === 409 ? 'CONFLICT' : 'VALIDATION_ERROR', message, status, { code, queue: 'hold', ...more });

export interface Known { sku: string; name: string }
/** Mọi mặt hàng nêu trong đơn, kể cả hàng đã ngừng; mã lạ thì giữ đơn lại. */
export async function knownItems(tx: Tx, t: string, i: SubmitIn): Promise<Map<string, Known>> {
  const ids = [...new Set([...i.cart.lines, ...i.result.lines].map((l) => l.item_id))];
  const found = new Map((await sql<{ id: string } & Known>`SELECT id, code AS sku, name FROM cc_items WHERE tenant_id = ${t}::bigint AND id = ANY(${ids}::text[])`.execute(tx)).rows.map((r) => [r.id, { sku: r.sku, name: r.name }]));
  const odd = ids.filter((x) => !found.has(x));
  if (odd.length) throw hold('OFFLINE_ITEM_UNKNOWN', 'Đơn có mặt hàng không nằm trong danh mục của cửa hàng', 400, { items: odd });
  return found;
}

const FORBIDDEN = ['redeem', 'vouchers', 'debt', 'ship_collect', 'online_id', 'qr_wait'] as const;
const given = (v: unknown) => !(v === undefined || v === null || v === false || v === '' || (Array.isArray(v) && v.length === 0) || (typeof v === 'string' && /^0(\.0+)?$/.test(v)));
export function assertAllowed(i: SubmitIn): void {
  const odd = [...FORBIDDEN.filter((k) => given(i.cart[k])), ...(i.cart.promo?.coupons.length ? ['coupons'] : [])];
  if (odd.length) throw hold('OFFLINE_NOT_ALLOWED', 'Đơn lập lúc mất mạng không nhận đổi điểm, voucher, mã giảm giá, ghi nợ, thu hộ ship, đơn online', 400, { fields: odd });
}

/** Tiền đã thu phải bằng tổng đã in; chỉ nhận hình thức trả ngay. */
export function settle(i: SubmitIn): Settlement & { offset: string } {
  const odd = i.payments.find((p) => !['TM', 'CK', 'POS'].includes(p.method));
  if (odd) throw hold('OFFLINE_PAYMENT_METHOD', `Bán khi mất mạng chỉ nhận tiền mặt, chuyển khoản, quẹt thẻ; đơn có "${odd.method}"`);
  try { return { ...settlePayments(i.result.total, i.payments), offset: '0' }; } catch (e) {
    if (e instanceof SaleRuleError || e instanceof DecimalError) throw hold('OFFLINE_PAYMENT_MISMATCH', e.message);
    throw e;
  }
}

/** Đơn theo phiếu đã in. Các dòng cộng lại không ra tổng thì là lỗi của máy bán, không ghi. */
export function printedQuote(i: SubmitIn, known: ReadonlyMap<string, Known>, heads: ReadonlyMap<string, ItemHead>): Quote {
  let lines: QuotedLine[];
  try {
    if (new Set(i.result.lines.map((l) => l.line_key)).size !== i.result.lines.length) throw new DecimalError('Mã dòng bị trùng');
    lines = i.result.lines.map((l) => {
      const h = heads.get(l.item_id), taxCode = h?.taxCode ?? l.tax_code, k = known.get(l.item_id)!;
      if (l.is_gift && toScaled(l.unit_price_gross, 2) !== 0n) throw new DecimalError(`Dòng quà ${k.sku} phải có giá 0`);
      const r = priceLine({ unitPriceGross: l.unit_price_gross, unitQty: l.qty, unitRatio: l.unit_ratio, discountGross: l.discount_gross, taxRate: rateOfTaxCode(taxCode) });
      if (toScaled(r.qtyBase, 4) <= 0n) throw new DecimalError(`Số lượng của ${k.sku} phải lớn hơn 0`);
      return { ...r, taxCode, lineKey: l.line_key, itemId: l.item_id, sku: k.sku, name: k.name, unit: l.unit, unitQty: l.qty, unitRatio: l.unit_ratio, unitPriceGross: l.unit_price_gross, discountGross: l.discount_gross, isGift: l.is_gift, sendTax: h?.sendTax !== false && !(l.is_gift && l.bill_z) };
    });
  } catch (e) {
    if (e instanceof DecimalError || e instanceof SaleRuleError) throw hold('OFFLINE_RESULT_BROKEN', e.message);
    throw e;
  }
  const totals = sumLines(lines);
  if (toScaled(totals.total, 2) !== toScaled(i.result.total, 2)) throw hold('OFFLINE_RESULT_BROKEN', `Các dòng cộng lại được ${totals.total}, khác tổng đã in ${i.result.total}`);
  return { lines, totals };
}

/** Chia tiền giảm cho n chương trình, đơn vị 1/100 đồng: mỗi phần tròn đồng, phần dư vào chương trình đầu, tổng không đổi. */
function splitCut(discount: string, n: number): bigint[] {
  const all = toScaled(discount, 2), each = n ? (all / BigInt(n) / 100n) * 100n : 0n;
  return Array.from({ length: n }, (_, k) => (k === 0 ? all - each * BigInt(n - 1) : each));
}

/** Khuyến mại theo phiếu đã in, để trả hàng và đếm hạn mức đúng với hàng khách đã cầm. Phiếu chỉ cho biết tiền giảm của cả dòng: dòng có nhiều chương trình thì chia đều theo đồng, phần dư vào chương trình đầu; phần bằng 0 không ghi (migration 0215). */
export async function printedUses(tx: Tx, t: string, i: SubmitIn, q: Quote): Promise<StoredUse[]> {
  const ids = [...new Set(i.result.lines.flatMap((l) => l.program_ids))];
  if (!ids.length) return [];
  const info = new Map((await sql<Pick<ProgramRow, 'id' | 'code' | 'name' | 'rules' | 'options'>>`SELECT id, code, name, rules, options FROM kiot_khuyen_mai WHERE tenant_id = ${t}::bigint AND id = ANY(${ids}::text[])`.execute(tx)).rows.map((r) => [r.id, r]));
  const ver = new Map(i.result.programs.map((p) => [p.program_id, p])), base = new Map(q.lines.map((l) => [l.lineKey, l.qtyBase]));
  return i.result.lines.flatMap((l) => {
    const mine = [...new Set(l.program_ids)].filter((id) => info.has(id)), cut = splitCut(l.discount_gross, mine.length);
    return mine.flatMap((id, n): StoredUse[] => {
      if (!l.is_gift && cut[n] === 0n) return [];
      const p = info.get(id)!, v = ver.get(id);
      return [{ lineKey: l.line_key, programId: id, code: p.code, name: p.name, viaCoupon: false, discount: fromScaled(l.is_gift ? 0n : cut[n]!, 2), giftKey: l.is_gift ? `in:${l.line_key}` : '', mainItems: l.is_gift ? mainItemsOf(p) : [], qtyBase: base.get(l.line_key)!, bundles: [], version: v?.version ?? null, hash: v?.hash ?? null }];
    });
  });
}
