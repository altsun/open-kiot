// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-28 11:08 PM Johnny Chu - Chu Hoàng Anh] P-OFF-MAY-CHU — các lý do chờ duyệt của đơn lập lúc mất mạng và phần đơn chưa gửi lúc chốt ca. Không nạp tệp nào của bán hàng: màn đơn, trả hàng và ca đều dùng.
import { z } from 'zod';

export const REASONS = ['PRICE_MISMATCH', 'TOTAL_MISMATCH', 'TAX_MISMATCH', 'UNIT_MISMATCH', 'PROMO_VERSION_STALE', 'PROMO_MISMATCH', 'PROMO_QUOTA', 'STOCK_SHORT', 'QTY_DECIMAL', 'MANUAL_NO_RIGHT', 'ITEM_NOT_SELLABLE', 'HISTORY_MISSING',
  'SALE_NO_INVALID', 'CLOCK_SKEW', 'CASHIER_NO_RIGHT', 'COUNTER_CLOSED', 'SALE_RULE', 'BOOK_CLOSED', 'SHIFT_MISSING'] as const;
export type Reason = (typeof REASONS)[number];
export const reasonOut = z.object({ reason: z.enum(REASONS), message: z.string(), items: z.array(z.string()).optional() });
/** Gom lý do: một lý do một dòng, mã hàng cộng dồn. */
export class Reasons {
  private readonly all = new Map<Reason, { message: string; items: Set<string> }>();
  add(reason: Reason, message: string, sku?: string): void {
    const cur = this.all.get(reason) ?? { message, items: new Set<string>() };
    if (sku) cur.items.add(sku);
    this.all.set(reason, cur);
  }
  has(...r: readonly Reason[]): boolean { return r.some((x) => this.all.has(x)); }
  list(): z.infer<typeof reasonOut>[] { return REASONS.flatMap((r) => { const x = this.all.get(r); return x ? [{ reason: r, message: x.message, ...(x.items.size ? { items: [...x.items] } : {}) }] : []; }); }
}

/** Đơn lập lúc mất mạng còn nằm trên máy khi chốt ca: số do máy bán khai. */
export const offlinePending = z.object({ count: z.number().int().min(0).max(10_000), total: z.string().regex(/^\d{1,14}(\.\d{1,2})?$/, 'Số tiền dạng chuỗi, tối đa 2 số lẻ'), reason: z.string().trim().max(300).default('') })
  .refine((o) => o.count === 0 || o.reason.length >= 3, { message: 'Còn đơn chưa gửi: ghi lý do vẫn chốt ca, từ 3 ký tự', path: ['reason'] });
