// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer kernel
// [2026-12-27 03:07 PM Johnny Chu - Chu Hoàng Anh] L4-LO-1 — luật chọn lô (thuần, không I/O), theo hoanganh8389/open-ketoan:inventory.fefo-picking R01, R02, R05 (open-ketoan@e387cf7f4 packages/kernel/src/modules/inventory/lot.service.ts).
//   Kết quả chỉ gồm phần lấy từ lô; phần còn lại là phần không lô (ADR-0012 §4), không báo lỗi ở đây: chặn bán âm là việc của chính sách tồn.
import { fromScaled, SCALE, toScaled } from './decimal.js';

export type LotHow = 'fefo' | 'chosen' | 'origin';
export interface LotOnHand { lotId: string; expDate: string | null; firstDate: string; qty: string }
export interface LotQty { lotId: string; qty: string }
export interface LotPart extends LotQty { how: LotHow }

const n = (s: string) => toScaled(s, SCALE.qty), s = (x: bigint) => fromScaled(x, SCALE.qty), min = (a: bigint, b: bigint) => (a < b ? a : b);
const CUOI = '9999-12-31';
/** Hạn gần trước, lô không hạn sau cùng; cùng hạn thì lô vào trước, rồi lô khai trước. */
export const lotOrder = (a: LotOnHand, b: LotOnHand): number => {
  const x = a.expDate ?? CUOI, y = b.expDate ?? CUOI;
  if (x !== y) return x < y ? -1 : 1;
  if (a.firstDate !== b.firstDate) return a.firstDate < b.firstDate ? -1 : 1;
  return BigInt(a.lotId) < BigInt(b.lotId) ? -1 : 1;
};

/**
 * Hàng ra. `origin`: các lô phải lấy trước (đảo một lần nhận, trả hàng đã nhận). Còn thiếu thì tự chọn theo hạn.
 * `saleDate`: có khi bán; bỏ lô hết hạn trước ngày đó, hết hạn đúng ngày bán vẫn lấy.
 */
export function pickLots(need: string, stock: readonly LotOnHand[], o: { origin?: readonly LotQty[]; saleDate?: string } = {}): LotPart[] {
  const con = new Map(stock.map((l) => [l.lotId, n(l.qty)])), out: LotPart[] = [];
  let left = n(need);
  const lay = (lotId: string, cap: bigint, how: LotHow) => {
    const q = min(left, min(cap, con.get(lotId) ?? 0n));
    if (q <= 0n) return;
    out.push({ lotId, qty: s(q), how }); left -= q; con.set(lotId, con.get(lotId)! - q);
  };
  for (const g of o.origin ?? []) lay(g.lotId, n(g.qty), 'origin');
  for (const l of [...stock].sort(lotOrder)) if (!(o.saleDate && l.expDate && l.expDate < o.saleDate)) lay(l.lotId, con.get(l.lotId)!, 'fefo');
  return out;
}

/** Hàng quay về hoặc tới nơi: vào đúng các lô đã đi, theo thứ tự đã đi, không quá số của từng lô. Dư ra là phần không lô. */
export function fillLots(qty: string, origin: readonly LotQty[]): LotPart[] {
  let left = n(qty);
  return origin.flatMap((g) => { const q = min(left, n(g.qty)); if (q <= 0n) return []; left -= q; return [{ lotId: g.lotId, qty: s(q), how: 'origin' as const }]; });
}

export interface CountedLot { lotNo: string; expDate: string | null; qty: string }
export type LotCountError = 'LOT_EMPTY' | 'LOT_DUPLICATE' | 'LOT_OVER_COUNTED';
/** Số đếm theo lô của một mặt hàng: lô phải có số hoặc hạn, không trùng, tổng không quá số đếm. */
export function checkLotCount(counted: string, lots: readonly CountedLot[]): LotCountError | null {
  if (lots.some((l) => !l.lotNo && !l.expDate)) return 'LOT_EMPTY';
  if (new Set(lots.map((l) => `${l.expDate ?? ''}|${l.lotNo}`)).size !== lots.length) return 'LOT_DUPLICATE';
  return lots.reduce((t, l) => t + n(l.qty), 0n) > n(counted) ? 'LOT_OVER_COUNTED' : null;
}
/** Chênh có dấu để tồn từng lô đúng bằng số đếm; lô không có trong lần đếm thì về 0. */
export function lotCountDiff(have: readonly LotQty[], want: readonly LotQty[]): LotQty[] {
  const w = new Map(want.map((l) => [l.lotId, n(l.qty)])), h = new Map(have.map((l) => [l.lotId, n(l.qty)]));
  return [...new Set([...h.keys(), ...w.keys()])].flatMap((id) => { const d = (w.get(id) ?? 0n) - (h.get(id) ?? 0n); return d === 0n ? [] : [{ lotId: id, qty: s(d) }]; });
}
/** Phần không lô = tồn − tổng các lô; âm khi bán quá tồn lô còn hạn. */
export const noLotQty = (onHand: string, lots: readonly LotQty[]): string => s(lots.reduce((t, l) => t - n(l.qty), n(onHand)));
