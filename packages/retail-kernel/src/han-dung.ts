// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer kernel
// [2026-12-27 03:34 PM Johnny Chu - Chu Hoàng Anh] L4-HAN-DUNG — hàng sắp hết hạn (thuần, không I/O), theo open-pos@104b3075 include/class-tgs-pos-expiring-products.php:21 (bộ lọc số ngày và "chỉ hàng có hạn", thứ tự, số gộp).
//   OpenPOS mỗi dòng là một mã định danh hoặc một mã con theo hạn; Kiot mỗi dòng là một lô, phần không lô là một dòng không hạn (ADR-0012 §1, §4).
import { fromScaled, SCALE, toScaled } from './decimal.js';

export interface ExpiryLot { lotNo: string; expDate: string | null; qty: string }
export interface ExpiryEntry extends ExpiryLot { daysLeft: number | null }
export interface ExpiryFilter { /** 0 = không giới hạn ngày */ days: number; /** chỉ lô có hạn dùng */ datedOnly: boolean }

/** Số ngày tới hạn; 0 = hết hạn hôm nay, âm = đã quá hạn, null = không hạn. */
export const daysLeft = (exp: string | null, today: string): number | null => (exp ? (Date.parse(exp) - Date.parse(today)) / 86_400_000 : null); // hai mốc cùng 0 giờ UTC nên luôn là số nguyên

/** Các lô cần xem của một mặt hàng: cùng số lô, cùng hạn ở nhiều kho thì gộp; quá hạn vẫn có; gần hạn trước, không hạn sau cùng. */
export function expiryEntries(lots: readonly ExpiryLot[], noLot: string, today: string, f: ExpiryFilter): ExpiryEntry[] {
  const gop = new Map<string, { lotNo: string; expDate: string | null; q: bigint }>();
  for (const l of [...lots, { lotNo: '', expDate: null, qty: noLot }]) {
    const k = `${l.expDate ?? ''}|${l.lotNo}`, cu = gop.get(k), q = toScaled(l.qty, SCALE.qty);
    if (cu) cu.q += q; else gop.set(k, { lotNo: l.lotNo, expDate: l.expDate, q });
  }
  return [...gop.values()].filter((l) => l.q > 0n).map((l) => ({ lotNo: l.lotNo, expDate: l.expDate, qty: fromScaled(l.q, SCALE.qty), daysLeft: daysLeft(l.expDate, today) }))
    .filter((e) => (e.daysLeft === null ? !f.datedOnly : f.days === 0 || e.daysLeft <= f.days))
    .sort((a, b) => (a.daysLeft ?? Infinity) === (b.daysLeft ?? Infinity) ? (a.lotNo < b.lotNo ? -1 : a.lotNo > b.lotNo ? 1 : 0) : (a.daysLeft ?? Infinity) < (b.daysLeft ?? Infinity) ? -1 : 1);
}

/** Số gộp của mặt hàng; `entries` đã xếp gần hạn trước. */
export function expirySummary(entries: readonly ExpiryEntry[]): { totalQty: string; earliest: string | null; minDays: number | null } {
  const dau = entries[0];
  return { totalQty: fromScaled(entries.reduce((t, e) => t + toScaled(e.qty, SCALE.qty), 0n), SCALE.qty), earliest: dau?.expDate ?? null, minDays: dau?.daysLeft ?? null };
}
