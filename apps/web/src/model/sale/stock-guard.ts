// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 11:15 AM Johnny Chu - Chu Hoàng Anh] P3-2 — MODEL thuần: chặn thêm hàng khi biết chắc chưa khai thuế, chưa có giá hoặc hết tồn. ADAPT open-pos@104b3075:react/src/features/cart/stockGuard.ts (addBlockReason, noPriceReason):
//   tồn đã nằm trong MỌI hoá đơn đang mở đều tính. Chỉ chặn khi cửa hàng đặt chính sách tồn `block`; máy chủ vẫn kiểm lần cuối lúc xác nhận.
import { SCALE, fromScaled, toScaled } from '@open-kiot/retail-kernel';
import { defaultUnit, type CartLine, type CartState, type FoundItem } from './cart';

const Q = (v: string) => toScaled(v, SCALE.qty);
const R = (v: string) => toScaled(v, SCALE.ratio);
const ONE_R = 10n ** BigInt(SCALE.ratio);
const ratioOf = (l: CartLine) => l.units.find((u) => u.unit === l.unit)?.ratio ?? '1';
/** Tổng theo ĐVT gốc của một mặt hàng, ở thang qty × ratio. */
const heldIn = (lines: readonly CartLine[], itemId: string) => lines.filter((l) => l.itemId === itemId).reduce((t, l) => t + Q(l.qty) * R(ratioOf(l)), 0n);
const base = (v: bigint) => fromScaled(v / ONE_R, SCALE.qty);

export type AddBlock =
  | { code: 'not_for_sale'; name: string }
  | { code: 'no_tax'; name: string }
  | { code: 'no_price'; name: string; unit: string }
  | { code: 'out'; name: string }
  | { code: 'short'; name: string; unit: string; available: string }
  | { code: 'held'; name: string; available: string; where: { no: number; qty: string }[] };

export function addBlock(s: CartState, it: FoundItem, enforceStock: boolean): AddBlock | null {
  if (it.not_for_sale) return { code: 'not_for_sale', name: it.name };
  if (it.tax_code === null) return { code: 'no_tax', name: it.name };
  const unit = defaultUnit(it.units);
  const u = it.units.find((x) => x.unit === unit);
  if (!u || u.price_gross === null) return { code: 'no_price', name: it.name, unit };
  if (!enforceStock) return null;
  const holders = s.tabs.map((t) => ({ no: t.no, held: heldIn(t.lines, it.item_id) })).filter((h) => h.held > 0n);
  const available = Q(it.qty_available) * ONE_R;
  if (available - holders.reduce((t, h) => t + h.held, 0n) >= Q('1') * R(u.ratio)) return null;
  if (holders.length) return { code: 'held', name: it.name, available: it.qty_available, where: holders.map((h) => ({ no: h.no, qty: base(h.held) })) };
  return available > 0n ? { code: 'short', name: it.name, unit, available: it.qty_available } : { code: 'out', name: it.name };
}

/** Cột "SL tồn" của dòng: số bán được theo ĐVT của dòng (làm tròn xuống) sau khi trừ phần các hoá đơn khác đang giữ (LegacyCartTable.tsx canSell). */
export function sellable(s: CartState, tabId: string, l: CartLine): { qty: string; heldElsewhere: string; over: boolean } {
  const other = s.tabs.filter((t) => t.id !== tabId).reduce((t, x) => t + heldIn(x.lines, l.itemId), 0n);
  const free = Q(l.available) * ONE_R - other;
  const per = Q('1') * R(ratioOf(l));
  const whole = free > 0n && per > 0n ? free / per : 0n;
  const mine = heldIn(s.tabs.find((t) => t.id === tabId)?.lines ?? [], l.itemId);
  return { qty: String(whole), heldElsewhere: base(other), over: mine > free };
}
