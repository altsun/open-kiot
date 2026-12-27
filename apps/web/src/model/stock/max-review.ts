// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 07:52 PM Johnny Chu - Chu Hoàng Anh] L4-MAN-DMD — MODEL thuần của phần duyệt phiếu tồn max: ai được duyệt, ô chốt số, số nào khác số đề nghị. Luật ở máy chủ: retail.stock-max R01, R02, R07.
import { sameQty } from '@open-kiot/retail-kernel';
import { showQty, type Fmt } from '../sale/money';
import { readStock } from './lines';
import type { FinalCell, MaxDoc, MaxLine } from './max-api';

/** Số đang gõ theo ô; ô chưa gõ là số đề nghị. */
export type Typed = Readonly<Record<string, string>>;
export interface ReviewRow { key: string; line: MaxLine; chi_nhanh: string; proposed: string; final: string | null; text: string; /** Dòng đầu của mặt hàng: chỉ dòng này hiện tên và nút gắn mã. */ first: boolean }

const waits = (l: MaxLine) => !l.item_id;
/** Phiếu chờ duyệt, hoặc đã duyệt mà còn dòng chờ gắn mã. */
export const reviewable = (d: Pick<MaxDoc, 'status' | 'lines'>, can: boolean): boolean => can && (d.status === 'submitted' || (d.status === 'approved' && d.lines.some(waits)));
export const reviewRows = (d: Pick<MaxDoc, 'lines'>, typed: Typed, f: Fmt): ReviewRow[] => d.lines.flatMap((line) => line.cells.map((c, i) => {
  const key = `${c.chi_nhanh}|${line.line_key}`;
  return { key, line, chi_nhanh: c.chi_nhanh, proposed: c.proposed_max, final: c.final_max, text: typed[key] ?? showQty(c.proposed_max, f), first: i === 0 };
}));
/** Chỉ gửi ô chốt khác số đề nghị; còn ô trống hoặc gõ sai thì chưa duyệt được. */
export function finalCells(rows: readonly ReviewRow[], f: Fmt): { cells: FinalCell[] } | { bad: string; more: number } {
  const read = rows.map((r) => ({ r, max: readStock(r.text, f) })), bad = read.filter((x) => x.max === null);
  if (bad.length) return { bad: bad[0]!.r.line.sku || bad[0]!.r.line.name, more: bad.length - 1 };
  return { cells: read.filter((x) => !sameQty(x.max!, x.r.proposed)).map((x) => ({ line_key: x.r.line.line_key, chi_nhanh: x.r.chi_nhanh, max: x.max! })) };
}
export const waitCount = (d: Pick<MaxDoc, 'lines'>): number => d.lines.filter(waits).length;
