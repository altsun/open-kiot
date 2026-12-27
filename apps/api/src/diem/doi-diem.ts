// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 05:21 PM Johnny Chu - Chu Hoàng Anh] L2-DOI-DIEM — đổi điểm và voucher đổi điểm trong báo giá (chỉ tính, không ghi): quà thành dòng 0đ, voucher chia vào dòng sau khuyến mại. Theo open-ketoan@e387cf7f4:modules/loyalty/api/actions/redeem-quote.ts và modules/pos/api/domain/order.ts:258-292.
import { sql } from 'kysely';
import { z } from 'zod';
import { Errors } from '@bizcity/platform/core/errors';
import { addDiscount, fromScaled, quoteRedeem, tierOf, toScaled, voucherBlock, voucherFace, voucherOnLines, type Quote, type QuoteLineInput, type RedeemProblem, type RedeemQuote, type SaleItem, type VoucherBlock } from '@open-kiot/retail-kernel';
import { loadItems, type Tx } from '../ban-hang/nap.js';
import { policiesOf } from './luat.js';
import { currentProgram, pointsOf } from './so-diem.js';

export const redeemIn = z.array(z.string().min(3).max(90)).max(20);
const choice = z.object({ key: z.string(), kind: z.enum(['gift', 'voucher']), name: z.string(), points: z.number(), can_redeem: z.boolean(), sku: z.string(), item_name: z.string(), qty: z.number() });
const usedVoucher = z.object({ code: z.string(), name: z.string(), amount: z.string() });
export const redeemOut = z.object({ available: z.string(), points: z.number(), left: z.string(), choices: z.array(choice), gifts: z.array(z.object({ key: z.string(), line_key: z.string() })),
  problems: z.array(z.object({ code: z.string(), key: z.string(), message: z.string() })), voucher: usedVoucher.nullable() });

export interface VoucherRow { id: string; code: string; name: string; partner_code: string; type: 'amount' | 'percent'; value: string; max: string; min_order: string; expires_at: Date | null; status: 'active' | 'used' | 'revoked' }
const VOUCHER = sql`id::text, code, name, partner_code, discount_type AS type, discount_value::text AS value, max_discount::text AS max, min_order::text, expires_at, status`;
/** Voucher đổi điểm trong các mã thu ngân nhập (RULE-090: tra voucher trước, không khớp mới là mã chương trình). Chốt đơn khoá luôn các voucher này. */
export async function typedVouchers(tx: Tx, t: string, codes: readonly string[], lock: boolean): Promise<VoucherRow[]> {
  const up = [...new Set(codes.map((c) => c.toUpperCase()).filter(Boolean))];
  if (!up.length) return [];
  return (await sql<VoucherRow>`SELECT ${VOUCHER} FROM kiot_point_voucher WHERE tenant_id = ${t}::bigint AND code = ANY(${up}::text[]) ORDER BY id ${lock ? sql`FOR UPDATE` : sql``}`.execute(tx)).rows;
}
/** Voucher khách còn dùng được. */
export const activeVouchers = async (tx: Tx, t: string, customer: string): Promise<VoucherRow[]> => (await sql<VoucherRow>`SELECT ${VOUCHER} FROM kiot_point_voucher
  WHERE tenant_id = ${t}::bigint AND partner_code = ${customer} AND status = 'active' AND (expires_at IS NULL OR expires_at > now()) ORDER BY expires_at NULLS LAST, id`.execute(tx)).rows;

const vnd = (v: string) => Number(v).toLocaleString('vi-VN');
const WHY: Record<VoucherBlock, (v: VoucherRow) => string> = {
  VOUCHER_USED: (v) => `Voucher ${v.code} đã dùng`, VOUCHER_REVOKED: (v) => `Voucher ${v.code} đã bị thu hồi`, VOUCHER_EXPIRED: (v) => `Voucher ${v.code} đã hết hạn`,
  VOUCHER_NOT_OWNER: (v) => `Voucher ${v.code} của khách khác: chọn đúng khách rồi dùng`, VOUCHER_MIN_ORDER: (v) => `Đơn chưa đạt ${vnd(v.min_order)}đ để dùng voucher ${v.code}`,
};
const PROBLEM: Record<RedeemProblem['code'], (p: RedeemProblem) => string> = {
  REDEEM_OFF: () => 'Cửa hàng chưa bật đổi điểm', REWARD_UNAVAILABLE: () => 'Phần thưởng không đổi được: hết hạn, đã tắt hoặc đơn chưa đủ điều kiện', REWARD_TIER: () => 'Khách chưa đủ hạng để đổi phần thưởng này',
  POINTS_MIN: (p) => `Khách phải có ít nhất ${p.need} điểm mới được đổi`, POINTS_SHORT: (p) => `Không đủ điểm: cần ${p.need}`,
};

export interface RedeemPlan {
  lines: QuoteLineInput[]; items: Map<string, SaleItem>; quote: RedeemQuote; available: string;
  gifts: { key: string; lineKey: string }[]; voucher: { row: VoucherRow; amount: string; shares: Map<string, string> } | null;
  problems: { code: string; key: string; message: string }[]; voucherErrors: Record<string, { code: string; message: string }>;
}
export interface RedeemAsk { branch: string; kho: string; customer: string | undefined; redeem: readonly string[]; vouchers: readonly VoucherRow[]; now: number }

/** Tính phần đổi điểm trên đơn đã áp khuyến mại. Không có khách, không bật và không nhập voucher ⇒ null, giữ nguyên đơn. */
export async function planRedeem(tx: Tx, t: string, ask: RedeemAsk, lines: readonly QuoteLineInput[], base: Quote, known: ReadonlyMap<string, SaleItem>): Promise<RedeemPlan | null> {
  const p = await currentProgram(tx, t);
  if (!ask.redeem.length && !ask.vouchers.length && (ask.customer === undefined || !p.content.settings.redeem)) return null;
  const mine = ask.customer === undefined ? null : await pointsOf(tx, t, ask.customer), available = mine?.available ?? '0';
  const quote = quoteRedeem({ settings: p.content.settings, tiers: p.content.tiers, policies: policiesOf(p.content) }, ask.redeem,
    { branch: ask.branch, now: ask.now, total: base.totals.total, tier: mine?.tier ?? tierOf(p.content.tiers, '0').tier, available });
  const problems: RedeemPlan['problems'] = quote.problems.map((x) => ({ code: x.code, key: x.key, message: PROBLEM[x.code](x) }));
  if (ask.redeem.length && ask.customer === undefined) problems.unshift({ code: 'REDEEM_NEED_CUSTOMER', key: '', message: 'Đổi điểm phải chọn khách' });
  const wanted = quote.choices.filter((c) => c.kind === 'gift').map((c) => c.reward.item_id);
  const items = new Map([...known, ...await loadItems(tx, t, wanted.filter((i) => !known.has(i)), ask.kho)]), out = [...lines], gifts: RedeemPlan['gifts'] = [];
  if (!problems.length) for (const r of quote.rewards) {
    if (r.kind !== 'gift') continue;
    if (!items.has(r.reward.item_id)) { problems.push({ code: 'REWARD_UNAVAILABLE', key: r.key, message: `Quà ${r.reward.name} chưa bán được ở cửa hàng` }); continue; }
    const lineKey = `lp-${gifts.length + 1}`;
    gifts.push({ key: r.key, lineKey });
    out.push({ lineKey, itemId: r.reward.item_id, qty: String(r.reward.qty), isGift: true });
  }
  const voucherErrors: RedeemPlan['voucherErrors'] = {};
  let voucher: RedeemPlan['voucher'] = null;
  for (const v of ask.vouchers) {
    const why = voucherBlock({ status: v.status, expiresAt: v.expires_at?.toISOString() ?? null, owner: v.partner_code, minOrder: v.min_order }, { customer: ask.customer, total: base.totals.total, now: new Date(ask.now).toISOString() });
    if (why) { voucherErrors[v.code] = { code: why, message: WHY[why](v) }; continue; }
    if (voucher) { voucherErrors[v.code] = { code: 'VOUCHER_ONE_PER_ORDER', message: 'Mỗi đơn dùng một voucher đổi điểm' }; continue; }
    const s = voucherOnLines(voucherFace({ type: v.type, value: v.value, max: v.max }, base.totals.total), base.lines.filter((l) => !l.isGift).map((l) => ({ lineKey: l.lineKey, sku: l.sku, gross: l.gross })));
    if (s) voucher = { row: v, ...s }; else voucherErrors[v.code] = { code: 'VOUCHER_NO_ROOM', message: `Đơn không còn tiền để trừ voucher ${v.code}` };
  }
  return { lines: out.map((l) => { const s = voucher?.shares.get(l.lineKey); return s === undefined ? l : { ...l, discountGross: addDiscount(l.discountGross, s) }; }), items, quote, available, gifts, voucher, problems, voucherErrors };
}

/** Chốt đơn: còn lý do nào thì từ chối, không bỏ lặng phần khách đã chọn. */
export function assertRedeem(p: RedeemPlan): void {
  const v = Object.values(p.voucherErrors)[0], first = p.problems[0];
  if (first) throw Errors.conflict(first.message, { code: first.code, problems: p.problems });
  if (v) throw Errors.conflict(v.message, { code: v.code, coupon_errors: p.voucherErrors });
}

export function viewRedeem(p: RedeemPlan): z.infer<typeof redeemOut> {
  const left = toScaled(p.available, 2) - BigInt(p.quote.points) * 100n;
  return { available: p.available, points: p.quote.points, left: fromScaled(left > 0n ? left : 0n, 2), gifts: p.gifts.map((g) => ({ key: g.key, line_key: g.lineKey })), problems: p.problems,
    voucher: p.voucher && { code: p.voucher.row.code, name: p.voucher.row.name, amount: p.voucher.amount },
    choices: p.quote.choices.map((c) => { const i = c.kind === 'gift' ? p.items.get(c.reward.item_id) : undefined;
      return { key: c.key, kind: c.kind, name: c.reward.name, points: c.points, can_redeem: c.canRedeem && (c.kind === 'voucher' || i !== undefined), sku: i?.sku ?? '', item_name: i?.name ?? '', qty: c.reward.qty }; }) };
}
