// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-28 10:51 PM Johnny Chu - Chu Hoàng Anh] P-OFF-MAY-CHU — khuôn của đơn lập lúc mất mạng: giỏ để tính lại, kết quả đã in và đã thu, các lý do chờ duyệt.
import { z } from 'zod';
import { quoteIn } from '../actions/ban-hang.js';
import { reasonOut } from './ly-do.js';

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

const person = z.object({ id: z.string(), name: z.string() });
export const submitOut = z.object({
  intent_key: z.string(), sale_id: z.string(), sale_no: z.string(), printed_no: z.string(), version: z.number(), total: z.string(), ca_id: z.string().nullable(), received_at: z.string(),
  cashier: person, sent_by: person, seller_unverified: z.boolean(), outcome: z.enum(['posted', 'pending_approval', 'already_recorded']), replayed: z.boolean(), reasons: z.array(reasonOut), review_status: z.enum(['', 'pending', 'approved']),
});
