// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer kernel
// [2026-12-27 10:34 AM Johnny Chu - Chu Hoàng Anh] POS-TR — nghiệp vụ thuần của phiếu trả hàng tại quầy (không I/O).
//   Port open-ketoan modules/pos/api/domain/returns.ts (computeReturn, refundFor, splitRefund, daysSince, returnDeadline, quà tay NT-BH-087)
//   và open-pos POS-RULE-116/117/119/120/122. Tiền tính bằng bigint theo đồng, không float.
//   Tiền hoàn một dòng: lần chưa nốt = làm tròn(tiền dòng × SL trả ÷ SL bán); lần trả nốt nhận phần còn lại (luật A, ADR-0011).
//   Tách: lần trả nốt lấy phần chưa thuế còn lại; lần khác chưa thuế = làm tròn(tiền hoàn ÷ (1 + thuế suất)); thuế = tiền hoàn − chưa thuế.
import { SCALE, divRound, fromScaled, toScaled } from './decimal.js';

export class ReturnRuleError extends Error {
  constructor(readonly code: string, message: string, readonly details: Record<string, unknown> = {}) { super(message); this.name = 'ReturnRuleError'; }
}

/** Quà theo chương trình: mặt hàng mua làm phát sinh quà, trống = cả đơn. Không có ⇒ quà tay. */
export interface ProgramGift { programId: string; mainItems: readonly string[] }
/** Dòng của đơn gốc. Tiền là chuỗi đồng (có thể kèm ".00" như CSDL). SL theo ĐVT bán. */
export interface SoldLine { lineKey: string; itemId: string; qty: string; gross: string; net: string; tax: string; taxRate: string; isGift: boolean; unitRatio?: string; gift?: ProgramGift; /** Quà đổi điểm: không trả được (POS-RULE-122). */ kept?: boolean }
/** Đã trả trước đó của một dòng: cộng dồn SL, tiền hoàn, chưa thuế đã hoàn. */
export interface ReturnedSoFar { qty: string; refund: string; net: string }
export interface ReturnableLine { lineKey: string; itemId: string; isGift: boolean; soldQty: string; returnedQty: string; returnableQty: string; lineTotal: string; refundedAmount: string; unitRatio?: string; gift?: ProgramGift; kept?: boolean }
export interface ReturnRequestLine { lineKey: string; qty: string }
export interface ReturnLineResult { lineKey: string; itemId: string; isGift: boolean; qty: string; refund: string; net: string; tax: string }
export interface ReturnResult { lines: ReturnLineResult[]; refund: string; net: string; tax: string; late: boolean; deadline: string }

const Q = (s: string) => toScaled(s, SCALE.qty);
const qs = (v: bigint) => fromScaled(v, SCALE.qty);
/** Chuỗi tiền ⇒ bigint đồng ("100000.00" ⇒ 100000n). Tiền lẻ dưới đồng ⇒ lỗi (Kiot bán theo đồng). */
const dong = (s: string): bigint => {
  const v = toScaled(s, SCALE.money);
  if (v % 100n !== 0n) throw new ReturnRuleError('MONEY_NOT_DONG', `Tiền "${s}" có phần lẻ dưới đồng`);
  return v / 100n;
};
const ds = (v: bigint) => v.toString();
const NONE: ReturnedSoFar = { qty: '0', refund: '0', net: '0' };

export function returnableLines(lines: readonly SoldLine[], done: ReadonlyMap<string, ReturnedSoFar>): ReturnableLine[] {
  return lines.map((l) => {
    const d = done.get(l.lineKey) ?? NONE;
    const left = l.kept ? 0n : Q(l.qty) - Q(d.qty);
    return { lineKey: l.lineKey, itemId: l.itemId, isGift: l.isGift, soldQty: qs(Q(l.qty)), returnedQty: qs(Q(d.qty)),
      returnableQty: qs(left > 0n ? left : 0n), lineTotal: ds(dong(l.gross)), refundedAmount: ds(dong(d.refund)),
      ...(l.unitRatio === undefined ? {} : { unitRatio: l.unitRatio }), ...(l.gift ? { gift: l.gift } : {}), ...(l.kept ? { kept: true } : {}) };
  });
}

/** Tiền hoàn (gồm thuế) của một dòng cho SL trả lần này. */
export function refundFor(l: SoldLine, d: ReturnedSoFar, qty: string): bigint {
  const q = Q(qty), sold = Q(l.qty);
  if (q <= 0n) return 0n;
  if (Q(d.qty) + q >= sold) return dong(l.gross) - dong(d.refund);
  return divRound(dong(l.gross) * q, sold);
}

/** Tách tiền hoàn thành chưa thuế / thuế. Thuế suất là phần trăm ("8", "3.5"); KCT ⇒ "0". */
export function splitRefund(l: SoldLine, d: ReturnedSoFar, qty: string, refund: bigint): { net: bigint; tax: bigint } {
  const net = Q(d.qty) + Q(qty) >= Q(l.qty) ? dong(l.net) - dong(d.net) : divRound(refund * 10000n, 10000n + toScaled(l.taxRate, 2));
  return { net, tax: refund - net };
}

const at = (d: string) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) throw new ReturnRuleError('DATE_INVALID', `Ngày "${d}" không theo YYYY-MM-DD`);
  return Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10));
};
/** Số ngày lịch kể từ ngày bán (POS-RULE-116). */
export const daysSince = (businessDate: string, today: string): number => Number((BigInt(at(today)) - BigInt(at(businessDate))) / 86_400_000n);
/** Hạn cuối được trả = ngày bán + số ngày (POS-RULE-117). */
export function returnDeadline(businessDate: string, days: number): string {
  return new Date(at(businessDate) + days * 86_400_000).toISOString().slice(0, 10);
}

// [2026-12-27 02:18 PM Johnny Chu - Chu Hoàng Anh] L2-TQ — quà theo chương trình trả theo tỉ lệ (open-pos react/packages/pos-core/src/returns.ts:63-101, POS-RULE-119)
/**
 * Quà phải trả kèm: lineKey quà ⇒ SL tối thiểu trên phiếu này (gồm phần đã xin trả).
 * Quà theo chương trình: suất còn được giữ = phần nguyên(quà đã tặng × hàng mua khách còn giữ ÷ hàng mua đã bán); giữ quá suất thì trả phần vượt, dòng quà đầu trước.
 * Hàng mua của chương trình đã chụp lúc bán; trống = cả đơn. Đếm theo ĐVT gốc nên bán lẫn hộp và gói vẫn đúng tỉ lệ.
 * Quà tay (POS-RULE-120): còn giữ hàng mua nào thì giữ hết quà; trả hết hàng mua thì trả hết quà.
 */
export function requiredGiftReturns(avail: readonly ReturnableLine[], qty: ReadonlyMap<string, bigint>): Map<string, bigint> {
  const out = new Map<string, bigint>(), WHOLE = 10n ** BigInt(SCALE.qty);
  const asked = (l: ReturnableLine) => qty.get(l.lineKey) ?? 0n, held = (l: ReturnableLine) => Q(l.returnableQty) - asked(l);
  const base = (l: ReturnableLine, v: bigint) => v * toScaled(l.unitRatio ?? '1', SCALE.ratio);
  const groups = new Map<string, ReturnableLine[]>();
  for (const l of avail) if (l.isGift && !l.kept) { const k = l.gift ? `${l.gift.programId}|${l.gift.mainItems.join(',')}` : ''; groups.set(k, [...(groups.get(k) ?? []), l]); }
  for (const gifts of groups.values()) {
    const g = gifts[0]!.gift, mains = avail.filter((l) => !l.isGift && (!g?.mainItems.length || g.mainItems.includes(l.itemId)));
    const sold = mains.reduce((s, l) => s + base(l, Q(l.soldQty)), 0n), kept = mains.reduce((s, l) => s + base(l, held(l)), 0n);
    if (sold <= 0n) continue;
    const given = gifts.reduce((s, l) => s + Q(l.soldQty), 0n);
    const entitled = g ? (kept > 0n ? ((given * kept) / sold / WHOLE) * WHOLE : 0n) : kept > 0n ? given : 0n;
    let excess = gifts.reduce((s, l) => s + held(l), 0n) - entitled;
    for (const l of gifts) {
      const take = excess < held(l) ? excess : held(l);
      if (take <= 0n) continue;
      out.set(l.lineKey, asked(l) + take); excess -= take;
    }
  }
  return out;
}

export interface ReturnInput {
  lines: readonly SoldLine[];
  done: ReadonlyMap<string, ReturnedSoFar>;
  request: readonly ReturnRequestLine[];
  reason: string;
  businessDate: string;
  today: string;
  days: number;
  /** Quá hạn đã có người có quyền duyệt (kèm ghi chú duyệt). */
  approved: boolean;
}

export function computeReturn(input: ReturnInput): ReturnResult {
  if (!input.reason.trim()) throw new ReturnRuleError('RETURN_REASON', 'Thiếu lý do trả hàng');
  if (!input.request.length) throw new ReturnRuleError('RETURN_EMPTY', 'Chọn số lượng cần trả');
  const deadline = returnDeadline(input.businessDate, input.days);
  const late = daysSince(input.businessDate, input.today) > input.days;
  if (late && !input.approved) throw new ReturnRuleError('RETURN_EXPIRED', `Quá hạn trả (hạn cuối ${deadline}): cần người có quyền duyệt trả quá hạn`, { deadline });
  const byKey = new Map(input.lines.map((l) => [l.lineKey, l]));
  const avail = returnableLines(input.lines, input.done);
  const availByKey = new Map(avail.map((l) => [l.lineKey, l]));
  const qty = new Map<string, bigint>();
  for (const r of input.request) {
    const q = Q(r.qty);
    if (q <= 0n) throw new ReturnRuleError('RETURN_QTY', `Dòng ${r.lineKey}: số lượng trả phải > 0`, { line_key: r.lineKey });
    qty.set(r.lineKey, (qty.get(r.lineKey) ?? 0n) + q);
  }
  for (const [k, q] of qty) {
    const a = availByKey.get(k);
    if (!a) throw new ReturnRuleError('RETURN_QTY', `Dòng ${k} không có trong đơn`, { line_key: k });
    if (q > Q(a.returnableQty)) throw new ReturnRuleError('RETURN_QTY', `Dòng ${k}: còn trả được ${a.returnableQty}, xin trả ${qs(q)}`, { line_key: k, returnable: a.returnableQty });
  }
  const need = requiredGiftReturns(avail, qty);
  const missing = [...need].filter(([k, n]) => (qty.get(k) ?? 0n) < n).map(([k, n]) => ({ line_key: k, qty: qs(n) }));
  if (missing.length) throw new ReturnRuleError('RETURN_GIFT_REQUIRED', 'Trả hàng mua thì phải trả kèm quà tặng theo hàng đó', { gifts: missing });
  const lines: ReturnLineResult[] = [];
  let net = 0n, tax = 0n;
  for (const [k, q] of qty) {
    const l = byKey.get(k)!, d = input.done.get(k) ?? NONE;
    const refund = refundFor(l, d, qs(q));
    const s = splitRefund(l, d, qs(q), refund);
    net += s.net; tax += s.tax;
    lines.push({ lineKey: k, itemId: l.itemId, isGift: l.isGift, qty: qs(q), refund: ds(refund), net: ds(s.net), tax: ds(s.tax) });
  }
  return { lines, refund: ds(net + tax), net: ds(net), tax: ds(tax), late, deadline };
}
