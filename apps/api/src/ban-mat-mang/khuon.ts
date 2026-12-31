// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-28 10:51 PM Johnny Chu - Chu Hoàng Anh] P-OFF-MAY-CHU — khuôn của đơn lập lúc mất mạng: giỏ để tính lại, kết quả đã in và đã thu, các lý do chờ duyệt.
import { z } from 'zod';
import { quoteIn } from '../actions/ban-hang.js';

const MONEY = z.string().regex(/^\d{1,14}(\.\d{1,2})?$/, 'Số tiền dạng chuỗi, tối đa 2 số lẻ'), QTY = z.string().regex(/^\d{1,12}(\.\d{1,4})?$/), RATIO = z.string().regex(/^\d{1,12}(\.\d{1,6})?$/);
const ITEM = z.string().regex(/^[0-9A-HJKMNP-TV-Z]{26}$/), RANGE = ITEM, AT = z.string().datetime({ offset: true });
export const INTENT = z.string().min(8).max(128);
/** Các phần cần máy chủ: có mặt thì từ chối, không lặng lẽ bỏ qua. */
const no = z.unknown().optional();
const cart = quoteIn.extend({ note: z.string().trim().max(1000).optional(), debt: no, ship_collect: no, online_id: no, qr_wait: no });
export const resultLine = z.object({
  line_key: z.string().regex(/^[A-Za-z0-9_.-]{1,64}$/), item_id: ITEM, unit: z.string().min(1).max(20), unit_ratio: RATIO, qty: QTY, unit_price_gross: MONEY, discount_gross: MONEY.default('0'),
  tax_code: z.string().max(10), is_gift: z.boolean().default(false), bill_z: z.boolean().default(false), manual_reason: z.string().trim().max(200).optional(), program_ids: z.array(ITEM).max(50).default([]),
});
export type ResultLine = z.infer<typeof resultLine>;
export const submitIn = z.object({
  intent_key: INTENT, range_id: RANGE, seq: z.number().int().min(0), bundle_version: z.string().min(1).max(64), created_at: AT, sent_at: AT,
  sale_no: z.string().min(1).max(40).nullable(), printed_no: z.string().trim().min(1).max(40), seller_unverified: z.boolean().default(false), cart,
  result: z.object({ lines: z.array(resultLine).min(1).max(400), programs: z.array(z.object({ program_id: ITEM, version: z.number().int().min(1), hash: z.string().regex(/^[0-9a-f]{64}$/) })).max(100).default([]), total: MONEY }),
  payments: z.array(z.object({ method: z.string().max(32), amount: MONEY, tendered: MONEY.optional(), reference: z.string().max(120).optional() })).min(1).max(10),
});
export type SubmitIn = z.infer<typeof submitIn>;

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

const person = z.object({ id: z.string(), name: z.string() });
export const submitOut = z.object({
  intent_key: z.string(), sale_id: z.string(), sale_no: z.string(), printed_no: z.string(), version: z.number(), total: z.string(), ca_id: z.string().nullable(), received_at: z.string(),
  cashier: person, sent_by: person, seller_unverified: z.boolean(), outcome: z.enum(['posted', 'pending_approval', 'already_recorded']), replayed: z.boolean(), reasons: z.array(reasonOut), review_status: z.enum(['', 'pending', 'approved']),
});
