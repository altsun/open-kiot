// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer kernel
// [2026-12-27 05:33 PM Johnny Chu - Chu Hoàng Anh] P5-HDDT-DC — số khai của hoá đơn điều chỉnh giảm khi khách trả hàng. Tiền giảm đúng bằng tiền hoàn; cộng mọi lần không bao giờ vượt tờ hoá đơn gốc.
import { DecimalError, SCALE, divRound, toScaled } from './decimal.js';

export interface Declared { net: string; tax: string; gross: string }
export interface AdjustedLine {
  /** Số đã khai của dòng trên hoá đơn gốc. */
  invoice: Declared; taxRate: string;
  /** Khách đã trả cho cả dòng, theo sổ bán. */
  paid: string;
  /** Tiền hoàn của dòng này ở từng phiếu trả, theo thứ tự lập phiếu (kể cả phiếu chưa điều chỉnh thuế). */
  refunds: readonly string[];
}
const dong = (v: string): bigint => {
  const x = toScaled(v, SCALE.money);
  if (x % 100n !== 0n) throw new DecimalError('Số tiền phải là đồng nguyên');
  return x / 100n;
};
const least = (a: bigint, b: bigint) => (a < b ? a : b);

/**
 * Số giảm ở từng phiếu trả của một dòng. Phiếu làm tổng hoàn chạm số khách đã trả thì nhận hết phần còn lại của dòng trên hoá đơn,
 * nên trả đủ là về đúng 0 cả tiền hàng lẫn thuế. Kết quả chỉ phụ thuộc thứ tự phiếu, không phụ thuộc phiếu nào gửi thuế trước.
 */
export function invoiceReductions(l: AdjustedLine): Declared[] {
  const paid = dong(l.paid), left = { net: dong(l.invoice.net), tax: dong(l.invoice.tax), gross: dong(l.invoice.gross) };
  const rate = l.taxRate.trim().toUpperCase() === 'KCT' ? 0n : toScaled(l.taxRate, SCALE.rate);
  let refunded = 0n;
  return l.refunds.map((r) => {
    const back = dong(r);
    if (back < 0n) throw new DecimalError('Tiền hoàn phải ≥ 0');
    refunded += back;
    if (refunded > paid) throw new DecimalError('Tiền hoàn vượt số khách đã trả');
    const last = refunded === paid && back > 0n;
    const gross = last ? left.gross : least(back, left.gross);
    let net = last ? left.net : least(divRound(gross * 10_000n, 10_000n + rate), left.net);
    if (gross - net > left.tax) net = gross - left.tax;
    left.net -= net; left.tax -= gross - net; left.gross -= gross;
    return { net: net.toString(), tax: (gross - net).toString(), gross: gross.toString() };
  });
}
