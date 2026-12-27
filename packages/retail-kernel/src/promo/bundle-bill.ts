// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer kernel
// [[2026-12-27 02:28 PM Johnny Chu - Chu Hoàng Anh] L2-KM3 Johnny Chu - Chu Hoàng Anh] L2-KM3 — gom dòng đơn theo bộ combo để in bill (open-pos react/src/core/receipt.ts comboGroups): chỉ đổi cách in, tiền dòng và tổng giữ nguyên.
import { divRound, fromScaled, toScaled } from '../decimal.js';

/** Phần của một dòng thuộc một bộ, chụp lúc bán: `qtyBase` theo ĐVT nhỏ nhất, `amount` là tiền giảm của bộ chia vào dòng. */
export interface UseBundle { code: string; name: string; times: number; qtyBase: string; amount: string }
export interface BillLine { lineKey: string; unitQty: string; unitRatio: string; unitPriceGross: string; total: string }
export interface BillPart { lineKey: string; qty: string; gross: string; total: string }
export interface BundleGroup { programId: string; code: string; name: string; times: number; parts: BillPart[] }

/** Thành tiền từng phần = giá lẻ phần đó (tròn đồng) − tiền giảm của bộ; phần cuối của dòng (phần dư ngoài bộ, không dư thì bộ cuối) nhận chỗ còn lại để cộng đủ tiền dòng. */
export function bundleGroups(lines: readonly BillLine[], uses: readonly { lineKey: string; programId: string; bundles: readonly UseBundle[] }[]): { groups: BundleGroup[]; rest: BillPart[] } {
  const groups = new Map<string, BundleGroup>(), rest: BillPart[] = [];
  for (const l of lines) {
    const mine = uses.filter((u) => u.lineKey === l.lineKey).flatMap((u) => u.bundles.map((b) => ({ ...b, programId: u.programId })));
    if (!mine.length) continue;
    const gross = (q: bigint) => divRound(toScaled(l.unitPriceGross, 2) * q, 1_000_000n) * 100n;
    let left = toScaled(l.unitQty, 4), money = toScaled(l.total, 2);
    const parts = mine.map((b) => {
      const q = divRound(toScaled(b.qtyBase, 4) * 1_000_000n, toScaled(l.unitRatio, 6)), g = gross(q), total = g - toScaled(b.amount, 2);
      left -= q; money -= total;
      return { b, q, g, total };
    });
    if (left > 0n) rest.push({ lineKey: l.lineKey, qty: fromScaled(left, 4), gross: fromScaled(gross(left), 2), total: fromScaled(money, 2) });
    else parts[parts.length - 1]!.total += money;
    for (const { b, q, g, total } of parts) {
      const id = JSON.stringify([b.programId, b.code]), group = groups.get(id) ?? { programId: b.programId, code: b.code, name: b.name, times: b.times, parts: [] };
      group.parts.push({ lineKey: l.lineKey, qty: fromScaled(q, 4), gross: fromScaled(g, 2), total: fromScaled(total, 2) });
      groups.set(id, group);
    }
  }
  return { groups: [...groups.values()], rest };
}
