// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer kernel
// [2026-12-27 01:50 PM Johnny Chu - Chu Hoàng Anh] L2-Z — bill Z: phần hàng tặng 0đ của đơn, không lên hoá đơn thuế, in thành phiếu riêng cùng mã + "Z". Thuần.
//   open-pos react/src/core/{zBill,giftTax}.ts; open-ketoan modules/pos/api/domain/order.ts:309-326, 621-630. Căn cứ duy nhất là cờ gửi thuế, không đọc chữ cuối mã.
//   Không có chế độ cho dòng thu tiền vào bill Z (open-ketoan billZMode "any"): dòng đã thu tiền luôn ở bill chính.
import { SCALE, fromScaled, toScaled } from './decimal.js';
import { SaleRuleError } from './quote.js';

export interface BillZLine { lineKey: string; sku: string; name: string; unitQty: string; isGift: boolean; gross: string; sendTax: boolean }
const free = (l: Pick<BillZLine, 'gross'>) => toScaled(l.gross, SCALE.money) === 0n;

export const billZCode = (saleNo: string) => `${saleNo}Z`;

/** Dòng đi bill Z: các dòng không gửi thuế, và chỉ khi tất cả cùng 0đ. Có một dòng thu tiền thì không tách dòng nào. */
export function splitBillZ(lines: readonly Pick<BillZLine, 'lineKey' | 'gross' | 'sendTax'>[]): Set<string> {
  const z = lines.filter((l) => !l.sendTax);
  return new Set(z.every(free) ? z.map((l) => l.lineKey) : []);
}

/** Kiểm trước khi chốt: dòng thu ngân đưa sang bill Z phải là quà 0đ; đã có hàng tặng Z thì đơn phải có hàng mua có tiền ở bill chính. */
export function assertBillZ(lines: readonly BillZLine[], flagged: ReadonlySet<string>): void {
  for (const l of lines) {
    if (flagged.has(l.lineKey) && !(l.isGift && free(l))) throw new SaleRuleError('BILLZ_ONLY_GIFT', `Bill Z chỉ nhận quà 0đ: ${l.sku} ${l.isGift ? 'còn thu tiền' : 'không phải quà'}`, l.lineKey);
  }
  if (lines.some((l) => !l.sendTax && free(l)) && lines.every(free)) throw new SaleRuleError('BILLZ_NEED_MAIN', 'Tặng quà Z phải đi kèm hàng khách mua: thêm hàng mua rồi mới chốt');
}

export interface GiftTaxItem { sku: string; name: string; qty: string }
/** Quà dùng mã còn gửi lên thuế, gộp theo mã. Tặng mã có gửi thuế làm lệch tồn thuế và giá vốn. */
export function giftTaxOffenders(lines: readonly Pick<BillZLine, 'sku' | 'name' | 'unitQty' | 'isGift' | 'sendTax'>[]): GiftTaxItem[] {
  const out = new Map<string, { name: string; qty: bigint }>();
  for (const l of lines) if (l.isGift && l.sendTax) out.set(l.sku, { name: l.name, qty: (out.get(l.sku)?.qty ?? 0n) + toScaled(l.unitQty, SCALE.qty) });
  return [...out].map(([sku, o]) => ({ sku, name: o.name, qty: fromScaled(o.qty, SCALE.qty) }));
}
export const giftTaxMessage = (items: readonly Pick<GiftTaxItem, 'sku' | 'name'>[]) =>
  `Không ra được đơn: quà phải là mã không gửi thuế. Đang tặng mã có gửi thuế: ${items.map((o) => `${o.sku} (${o.name})`).join(', ')}. Chọn mã quà của sản phẩm đó.`;
