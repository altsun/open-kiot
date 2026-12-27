// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer kernel
// [2026-12-27 12:19 PM Johnny Chu - Chu Hoàng Anh] L4-TON — sổ kho theo mặt hàng, thẻ kho, tồn theo ĐVT bán (thuần, không I/O).
//   Nguồn: open-pos@104b3075 react/src/api/khoKetoan.ts (saleQty:54, movedFromMh24), functions/class-tgs-pos-bctk-sales-service.php (ledger:17, moved_skus:137, stock_card:224).
//   Số lượng là chuỗi theo ĐVT nhỏ nhất, bigint 4 số lẻ.
import { divRound, fromScaled, SCALE, toScaled } from './decimal.js';
import type { UnitDef } from './price-list.js';

const big = (s: string) => toScaled(s, SCALE.qty);
const out = (v: bigint) => fromScaled(v, SCALE.qty);

export type MoveReason = 'sale' | 'sale_void' | 'sale_return' | 'adjust' | 'opening' | 'transfer_out' | 'transfer_in' | 'transfer_return' | 'transfer_unreceive' | 'adjust_out';
export type LedgerColumn = 'nhap' | 'nhap_lai' | 'nhap_nb' | 'xuat_nb' | 'xuat_ban' | 'xuat_tra' | 'xuat_dc' | 'dc_signed' | 'khac';
/** Cột của từng lý do và chiều hiện: cột xuất hiện số dương. Huỷ / từ chối trừ ngược đúng cột đã ghi, không thành "Nhập". */
const COLUMN: Record<MoveReason, [LedgerColumn, 1n | -1n]> = {
  sale: ['xuat_ban', -1n], sale_void: ['xuat_ban', -1n], sale_return: ['nhap_lai', 1n], adjust: ['dc_signed', 1n], adjust_out: ['xuat_dc', -1n], opening: ['khac', 1n],
  transfer_out: ['xuat_nb', -1n], transfer_return: ['xuat_nb', -1n], transfer_in: ['nhap_nb', 1n], transfer_unreceive: ['nhap_nb', 1n],
};
const LABEL: [LedgerColumn, string][] = [['nhap', 'Nhập'], ['nhap_lai', 'Khách trả'], ['nhap_nb', 'Nhập NB'], ['xuat_nb', 'Xuất NB'], ['xuat_ban', 'Xuất bán'], ['xuat_tra', 'Xuất trả'],
  ['xuat_dc', 'Xuất ĐC'], ['dc_signed', 'ĐC ±'], ['khac', 'Khác']];
const MOVE_LABEL: Record<MoveReason, string> = { sale: 'Xuất bán', sale_void: 'Huỷ đơn bán', sale_return: 'Nhập lại (hoàn)', adjust: 'Điều chỉnh SL', opening: 'Tồn đầu kỳ', transfer_out: 'Xuất chuyển kho', transfer_in: 'Nhập chuyển kho',
  transfer_return: 'Hoàn xuất chuyển kho', transfer_unreceive: 'Bỏ nhận chuyển kho', adjust_out: 'Xuất điều chỉnh' };
export const moveLabel = (r: string): string => MOVE_LABEL[r as MoveReason] ?? 'Khác';

/** Tổng có dấu của một lý do: trước kỳ, trong kỳ, số lần ghi trong kỳ. */
export interface MoveSum { reason: string; before: string; period: string; times: number }
export type LedgerLine = Record<LedgerColumn, string> & { ton_dau: string; ton_cuoi: string; times: number };

/** Một dòng sổ kho. Lý do lạ vào cột "Khác" nên tồn đầu + các cột luôn bằng tồn cuối. */
export function ledgerLine(sums: readonly MoveSum[]): LedgerLine {
  const col = new Map<LedgerColumn, bigint>(LABEL.map(([k]) => [k, 0n]));
  let dau = 0n, cuoi = 0n, times = 0;
  for (const s of sums) {
    const [c, sign] = COLUMN[s.reason as MoveReason] ?? ['khac', 1n];
    col.set(c, col.get(c)! + sign * big(s.period));
    dau += big(s.before); cuoi += big(s.before) + big(s.period); times += s.times;
  }
  return { ...(Object.fromEntries([...col].map(([k, v]) => [k, out(v)])) as Record<LedgerColumn, string>), ton_dau: out(dau), ton_cuoi: out(cuoi), times };
}

/** Câu tóm tắt "Kiểm đặc biệt". Có ghi mà mọi cột bù trừ về 0 vẫn là hàng đã qua tay (moved_skus). */
export function movedSummary(l: LedgerLine): string {
  const parts = LABEL.filter(([k]) => big(l[k]) !== 0n).map(([k, label]) => `${label} ${viNumber(l[k])}`);
  return parts.length ? parts.join(' · ') : `${l.times} lần ghi, bù trừ về 0`;
}

/** "1234.5" ⇒ "1.234,5" như vi-VN. */
export function viNumber(s: string): string {
  const [n, le] = out(big(s)).split('.') as [string, string?];
  return n.replace(/\B(?=(\d{3})+(?!\d))/g, '.') + (le ? `,${le}` : '');
}

/** ĐVT để đọc tồn = ĐVT tỉ lệ lớn nhất > 1; không có thì ĐVT nhỏ nhất. */
export function stockUnitOf(units: readonly UnitDef[]): UnitDef {
  const lon = units.reduce((a, u) => (toScaled(u.ratio, SCALE.ratio) > toScaled(a.ratio, SCALE.ratio) ? u : a), units[0]!);
  return { unit: lon.unit, ratio: fromScaled(toScaled(lon.ratio, SCALE.ratio), SCALE.ratio) };
}
/** Giá hiện trên báo cáo làm tròn đồng (giá suy từ ĐVT lớn có số lẻ). */
export const wholeDong = (price: string | null): string => (price === null ? '0' : divRound(toScaled(price, 4), 10_000n).toString());

export interface SaleQty { text: string; n: string; u: string; r: string; ru: string; neg: boolean }
/** 25 hộp, thùng 24 ⇒ "1 Thùng (+1 Hộp lẻ)". */
export function saleQty(qty: string, sale: UnitDef, baseUnit: string): SaleQty {
  const k = toScaled(sale.ratio, SCALE.ratio), neg = big(qty) < 0n;
  if (k <= toScaled('1', SCALE.ratio)) return { text: `${viNumber(qty)} ${baseUnit}`.trim(), n: viNumber(qty), u: baseUnit, r: '', ru: '', neg };
  const abs = (neg ? -big(qty) : big(qty)) * 100n, whole = abs / k, rest = divRound(abs - whole * k, 100n);
  const n = `${neg ? '-' : ''}${viNumber(whole.toString())}`, r = rest ? viNumber(out(rest)) : '';
  return { text: `${n} ${sale.unit}${r ? ` (+${r} ${baseUnit} lẻ)` : ''}`, n, u: sale.unit, r, ru: r ? baseUnit : '', neg };
}

export interface CardMove { qty: string }
/** Tồn luỹ kế từng dòng thẻ kho. */
export function runningStock<T extends CardMove>(opening: string, moves: readonly T[]): { closing: string; rows: (T & { nhap: string; xuat: string; ton_luy_ke: string })[] } {
  let run = big(opening);
  const rows = moves.map((m) => {
    const d = big(m.qty);
    run += d;
    return { ...m, nhap: d > 0n ? out(d) : '0', xuat: d < 0n ? out(-d) : '0', ton_luy_ke: out(run) };
  });
  return { closing: out(run), rows };
}
