// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer kernel
// [[2026-12-27 05:48 PM Johnny Chu - Chu Hoàng Anh] L2-VOUCHER Johnny Chu - Chu Hoàng Anh] L2-VOUCHER — voucher của cửa hàng và của hãng trên một đơn (thuần): mã dùng được không, trừ bao nhiêu, tự phát voucher lần mua sau, thu hồi khi trả hàng.
//   Theo open-ketoan@e387cf7f4:modules/voucher/api/domain/voucher.ts, modules/pos/api/domain/voucher.ts và open-pos react/src/features/voucher/shopVoucher.ts.
import { fromScaled, SCALE, toScaled } from './decimal.js';
import { voucherFace, voucherOnLines, type VoucherLine, type VoucherValue } from './voucher.js';

export interface AutoRule { items: readonly string[]; min_qty: string; branches: readonly string[] }
export interface VoucherCampaign extends VoucherValue {
  id: string; name: string; status: 'active' | 'stopped';
  /** shop: chiết khấu chia vào dòng. brand: hãng trả thay, thành một dòng thanh toán theo hình thức kế toán khai. */
  issuer: 'shop' | 'brand'; paymentMethod: string;
  /** cash: trừ cả đơn. next_purchase: chỉ trừ vào các mặt hàng áp dụng. */
  kind: 'cash' | 'next_purchase'; items: readonly string[];
  branches: readonly string[]; minOrder: string; perCustomer: number;
  validFrom: string; validTo: string | null; validDays: number; autoRule: AutoRule | null;
}
export interface VoucherCode { code: string; status: 'active' | 'used' | 'revoked'; /** Rỗng = mã phát theo lô, ai cầm cũng dùng. */ phone: string; partnerCode: string; expiresOn: string | null; usedIn: string }
export interface VoucherOrder { customer: string; phone: string; branch: string; date: string; /** Tổng đơn sau khuyến mại, trước mọi voucher. */ total: string }
export type ShopLine = VoucherLine & { itemId: string; qtyBase: string };
export type ShopVoucherBlock = 'VOUCHER_NOT_FOUND' | 'VOUCHER_NOT_OWNER' | 'VOUCHER_USED' | 'VOUCHER_REVOKED' | 'VOUCHER_NOT_STARTED' | 'VOUCHER_EXPIRED' | 'VOUCHER_BRANCH' | 'VOUCHER_LIMIT' | 'VOUCHER_MIN_ORDER' | 'VOUCHER_NOT_APPLICABLE' | 'VOUCHER_NO_ROOM' | 'VOUCHER_NO_METHOD';

const s2 = (v: string) => toScaled(v, 2), DONG = 100n;
const inItems = (items: readonly string[], lines: readonly ShopLine[]) => lines.filter((l) => s2(l.gross) > 0n && items.includes(l.itemId));

/** Mã dùng được cho đơn này không; '' = được. `used` = số mã cùng đợt khách đã dùng, gồm cả mã đứng trước trong chính đơn này. */
export function shopVoucherBlock(v: VoucherCode, c: VoucherCampaign, o: VoucherOrder, lines: readonly ShopLine[], used: number): ShopVoucherBlock | '' {
  if (v.phone !== '' && v.phone !== o.phone && (v.partnerCode === '' || v.partnerCode !== o.customer)) return 'VOUCHER_NOT_OWNER';
  if (v.status === 'used') return 'VOUCHER_USED';
  if (v.status === 'revoked' || c.status === 'stopped') return 'VOUCHER_REVOKED';
  if (o.date < c.validFrom) return 'VOUCHER_NOT_STARTED';
  if (v.expiresOn !== null && o.date > v.expiresOn) return 'VOUCHER_EXPIRED';
  if (c.branches.length && !c.branches.includes(o.branch)) return 'VOUCHER_BRANCH';
  if (c.perCustomer > 0 && used >= c.perCustomer) return 'VOUCHER_LIMIT';
  if (s2(o.total) < s2(c.minOrder)) return 'VOUCHER_MIN_ORDER';
  return c.kind === 'cash' || inItems(c.items, lines).length ? '' : 'VOUCHER_NOT_APPLICABLE';
}

export interface VoucherUse { code: string; campaignId: string; amount: string; /** Phần chia vào từng dòng; voucher hãng không chia. */ shares: Map<string, string>; paymentMethod: string }
export interface VoucherPlan { uses: VoucherUse[]; discounts: Map<string, string>; /** Voucher hãng trả thay khách. */ paid: string; errors: Map<string, ShopVoucherBlock> }
/**
 * Trừ các voucher vào đơn: voucher cửa hàng trước (chiết khấu từng dòng), voucher hãng sau (dòng thanh toán). `lines` = dòng hàng mua sau khuyến mại và voucher đổi điểm.
 * Phần trăm tính trên tiền trước khi trừ các voucher này. Mỗi mã trừ tối đa phần còn lại, phần thừa mất; không còn gì để trừ thì báo, không dùng mã đó.
 */
export function planShopVouchers(lines: readonly ShopLine[], vouchers: readonly { code: string; campaign: VoucherCampaign }[]): VoucherPlan {
  const left = new Map(lines.map((l) => [l.lineKey, s2(l.gross)])), out: VoucherPlan = { uses: [], discounts: new Map(), paid: '0', errors: new Map() };
  const total = (ls: readonly ShopLine[], of: (l: ShopLine) => bigint) => ls.reduce((t, l) => t + of(l), 0n), now = (l: ShopLine) => left.get(l.lineKey)!;
  let paid = 0n;
  const scopeOf = (c: VoucherCampaign) => (c.kind === 'cash' ? lines : inItems(c.items, lines)), face = (c: VoucherCampaign) => voucherFace(c, fromScaled(total(scopeOf(c), (l) => s2(l.gross)), 2));
  for (const { code, campaign: c } of vouchers.filter((v) => v.campaign.issuer === 'shop')) {
    const r = voucherOnLines(face(c), scopeOf(c).map((l) => ({ ...l, gross: fromScaled(now(l), 2) })));
    if (!r) { out.errors.set(code, 'VOUCHER_NO_ROOM'); continue; }
    for (const [k, v] of r.shares) { left.set(k, left.get(k)! - s2(v)); out.discounts.set(k, fromScaled(s2(out.discounts.get(k) ?? '0') + s2(v), 2)); }
    out.uses.push({ code, campaignId: c.id, amount: r.amount, shares: r.shares, paymentMethod: '' });
  }
  for (const { code, campaign: c } of vouchers.filter((v) => v.campaign.issuer === 'brand')) {
    if (c.paymentMethod === '') { out.errors.set(code, 'VOUCHER_NO_METHOD'); continue; }
    const amount = [s2(face(c)), total(lines, now) - paid, total(scopeOf(c), now)].reduce((a, b) => (a < b ? a : b)) / DONG * DONG;
    if (amount <= 0n) { out.errors.set(code, 'VOUCHER_NO_ROOM'); continue; }
    paid += amount;
    out.uses.push({ code, campaignId: c.id, amount: fromScaled(amount, 2), shares: new Map(), paymentMethod: c.paymentMethod });
  }
  return { ...out, paid: fromScaled(paid, 2) };
}

const addDays = (d: string, n: number) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
/** Hạn của mã phát ngày `issued` (tính cả ngày phát): sớm hơn giữa số ngày dùng và ngày hết hạn của đợt. */
export function voucherExpiry(c: Pick<VoucherCampaign, 'validTo' | 'validDays'>, issued: string): string | null {
  const byDays = c.validDays > 0 ? addDays(issued, c.validDays - 1) : null;
  return byDays !== null && c.validTo !== null ? (byDays < c.validTo ? byDays : c.validTo) : byDays ?? c.validTo;
}

/** Số lượng hàng mua đủ điều kiện tự phát, theo đơn vị nhỏ nhất. */
export const qualifyingQty = (rule: Pick<AutoRule, 'items'>, lines: readonly { itemId: string; qtyBase: string }[]): string =>
  fromScaled(lines.reduce((t, l) => (rule.items.includes(l.itemId) ? t + toScaled(l.qtyBase, SCALE.qty) : t), 0n), SCALE.qty);

/** Đợt tự phát mà đơn này đạt: đang chạy, trong hạn, đúng cửa hàng, mua đủ số lượng. */
export function autoCampaigns(all: readonly VoucherCampaign[], o: { branch: string; date: string }, lines: readonly ShopLine[]): VoucherCampaign[] {
  return all.filter((c) => {
    const r = c.autoRule;
    if (!r || c.status !== 'active' || o.date < c.validFrom || (c.validTo !== null && o.date > c.validTo) || (r.branches.length && !r.branches.includes(o.branch))) return false;
    return toScaled(qualifyingQty(r, inItems(r.items, lines)), SCALE.qty) >= toScaled(r.min_qty, SCALE.qty);
  });
}

/** Trả một phần: hàng khách còn giữ dưới số lượng tối thiểu thì thu hồi mã tự phát chưa dùng. */
export const keepsVoucher = (bought: string, returned: string, minQty: string): boolean => toScaled(bought, SCALE.qty) - toScaled(returned, SCALE.qty) >= toScaled(minQty, SCALE.qty);
