// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer kernel
// [2026-12-27 06:22 PM Johnny Chu - Chu Hoàng Anh] L2-KM5 — khuyến mại theo lô / hạn dùng, và thông tin khách mà chương trình bắt buộc (thuần). Theo open-ketoan@e387cf7f4:apps/api/src/modules/system/rule-contracts/sale-promo-v2.ts (lotFilter, lotMatches, lotShare)
//   và modules/pos/api/domain/khach-bat-buoc.ts. Lô của từng dòng là lô dự kiến xuất, hạn gần trước, đúng cách kho sẽ trừ.
import { lotOrder, pickLots, type LotOnHand } from '../chon-lo.js';
import { fromScaled, SCALE, toScaled } from '../decimal.js';
import { daysLeft } from '../han-dung.js';

/** Khai nhiều tiêu chí thì lô phải khớp cả. */
export interface LotFilter {
  /** Hạn dùng còn từ 0 tới N ngày kể từ ngày bán. */
  expWithinDays?: number;
  /** Tháng (YYYY-MM) hoặc năm (YYYY) của hạn dùng. */
  expMonth?: string; expYear?: string;
  lotNos?: readonly string[];
}
/** Phần của dòng bán thuộc một lô, theo ĐVT nhỏ nhất. */
export interface LineLot { lotId?: string; lotNo: string; expDate: string | null; qty: string }

const up = (v: string) => v.trim().toUpperCase();
export function lotMatches(l: LineLot, f: LotFilter, date: string): boolean {
  if (f.lotNos?.length && !f.lotNos.some((n) => up(n) === up(l.lotNo))) return false;
  if (f.expYear && l.expDate?.slice(0, 4) !== f.expYear) return false;
  if (f.expMonth && l.expDate?.slice(0, 7) !== f.expMonth) return false;
  if (f.expWithinDays === undefined) return true;
  const left = daysLeft(l.expDate, date);
  return left !== null && left >= 0 && left <= f.expWithinDays;
}

/** Số lượng (4 số lẻ, ĐVT nhỏ nhất) của dòng thuộc lô khớp; dòng không biết lô thì không tính. */
export const matchedQty = (lots: readonly LineLot[] | undefined, f: LotFilter, date: string): bigint =>
  (lots ?? []).reduce((t, l) => (lotMatches(l, f, date) ? t + toScaled(l.qty, SCALE.qty) : t), 0n);

/** Lô dự kiến xuất của từng dòng: các dòng cùng mặt hàng lấy nối tiếp nhau, lô hết hạn trước ngày bán bị bỏ. */
export function projectLots(lines: readonly { key: string; itemId: string; qtyBase: string }[], stock: ReadonlyMap<string, readonly LotOnHand[]>, date: string): Map<string, LineLot[]> {
  const left = new Map([...stock].map(([id, lots]) => [id, [...lots].sort(lotOrder)])), out = new Map<string, LineLot[]>();
  for (const l of lines) {
    const lots = left.get(l.itemId);
    if (!lots) continue;
    const took = new Map(pickLots(l.qtyBase, lots, { saleDate: date }).map((p) => [p.lotId, p.qty]));
    out.set(l.key, lots.flatMap((x) => (took.has(x.lotId) ? [{ lotId: x.lotId, lotNo: x.lotNo ?? '', expDate: x.expDate, qty: took.get(x.lotId)! }] : [])));
    left.set(l.itemId, lots.map((x) => ({ ...x, qty: fromScaled(toScaled(x.qty, SCALE.qty) - toScaled(took.get(x.lotId) ?? '0', SCALE.qty), SCALE.qty) })));
  }
  return out;
}

// [2026-12-27 07:35 PM Johnny Chu - Chu Hoàng Anh] L2-KM5 — dòng bị tách món rẻ nhất vẫn dùng đúng các lô đã tính cho dòng gốc, không giành lô của dòng khác
/** Chia lô của một dòng cho các phần đã tách, theo thứ tự `parts` (phần còn bán đứng trước); `first` = lô được giảm giá, xếp vào phần còn bán trước. */
export function shareLots(lots: readonly LineLot[], parts: readonly { key: string; qtyBase: string }[], first: (l: LineLot) => boolean): Map<string, LineLot[]> {
  const left = [...lots.filter(first), ...lots.filter((l) => !first(l))].map((l) => ({ l, q: toScaled(l.qty, SCALE.qty) }));
  return new Map(parts.map((p) => {
    let need = toScaled(p.qtyBase, SCALE.qty);
    return [p.key, left.flatMap((x) => { const q = x.q < need ? x.q : need; if (q <= 0n) return []; x.q -= q; need -= q; return [{ ...x.l, qty: fromScaled(q, SCALE.qty) }]; })];
  }));
}

export const CUSTOMER_FIELDS = ['phone', 'name', 'address', 'tax_code', 'email', 'birthday'] as const;
export type CustomerField = (typeof CUSTOMER_FIELDS)[number];
export const CUSTOMER_FIELD_LABEL: Record<CustomerField, string> = { phone: 'SĐT', name: 'Tên khách', address: 'Địa chỉ', tax_code: 'MST', email: 'Email', birthday: 'Ngày sinh' };
/** Trường chương trình bắt buộc mà khách trên đơn còn thiếu; khách lẻ (null) thiếu mọi trường. */
export const missingCustomer = (required: readonly CustomerField[], c: Partial<Record<CustomerField, string | null>> | null): CustomerField[] => [...new Set(required)].filter((f) => !(c?.[f] ?? '').trim());
