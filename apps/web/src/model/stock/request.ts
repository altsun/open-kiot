// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 06:26 PM Johnny Chu - Chu Hoàng Anh] L4-MAN-DN — MODEL thuần của form đề nghị điều chuyển: thêm hàng, giới hạn theo tồn, đổi ĐVT, chọn nơi nhận, dòng gửi đi, câu chặn. PORT open-pos@104b3075:react/src/features/khoChuyen/requestForm.ts (pickProduct, maxQty, setQty, setUnit, collectItems, resolveBranch, filterBranches, submitProblem).
import { fromScaled, SCALE, toBaseQty, toScaled } from '@open-kiot/retail-kernel';
import { showQty, sumQty, type Fmt } from '../sale/money';
import { readStock, unitsOf, type Unit } from './lines';
import type { Receive, RequestBody, RequestItem } from './request-api';
import { fold, signQty } from './rows';
import type { StockRequest } from './transfer-api';

export interface PricedUnit extends Unit { price?: string | undefined }
/** `text` theo ĐVT đang chọn; `stock` theo ĐVT nhỏ nhất. `exp_date` bỏ trống = máy chủ lấy lô cùng số có hạn gần nhất. */
export interface ReqLine { key: string; item_id: string; sku: string; name: string; units: PricedUnit[]; unit: string; text: string; stock: string; note: string; lot_no: string; exp_date?: string | null | undefined }
const Q = (s: string) => toScaled(s, SCALE.qty), R = (s: string) => toScaled(s, SCALE.ratio), out = (n: bigint) => fromScaled(n, SCALE.qty), ONE = 10n ** BigInt(SCALE.ratio);
const ratioOf = (l: Pick<ReqLine, 'units' | 'unit'>) => l.units.find((u) => u.unit === l.unit)?.ratio ?? '1';

export function newLine(p: RequestItem, key: string, text: string, more: Partial<Pick<ReqLine, 'note' | 'lot_no' | 'exp_date'>> = {}): ReqLine {
  const units = unitsOf(p.unit, p.units).map((u) => ({ ...u, price: p.units.find((x) => x.unit === u.unit)?.price ?? (u.ratio === '1' ? p.price : undefined) }));
  return { key, item_id: p.item_id, sku: p.sku, name: p.name, units, unit: units[0]!.unit, text, stock: p.qty, note: '', lot_no: '', ...more };
}
/** Số lượng theo ĐVT nhỏ nhất; ô trống hoặc 0 là 0; đọc không ra số, hoặc quy đổi lẻ quá 4 số thì null. */
export function baseOf(l: ReqLine, f: Fmt): string | null {
  const n = l.text.trim() === '' ? '0' : readStock(l.text, f);
  if (n === null || signQty(n) === 0) return n;
  const b = toBaseQty(n, l.unit, l.units);
  return b.ok ? b.qtyBase : null;
}
/** Tồn còn lại cho dòng này sau khi trừ các dòng khác cùng mã, theo ĐVT đang chọn. ĐVT nhỏ nhất giữ phần lẻ, ĐVT lớn bỏ phần lẻ. */
export function maxOf(lines: readonly ReqLine[], l: ReqLine, f: Fmt): string {
  const left = lines.reduce((n, x) => (x.key !== l.key && x.item_id === l.item_id ? n - Q(baseOf(x, f) ?? '0') : n), Q(l.stock)), r = R(ratioOf(l));
  return left <= 0n ? '0' : r === ONE ? out(left) : out(((left * 100n) / r) * 10n ** BigInt(SCALE.qty));
}
/** Gõ quá số còn lại thì kéo về số còn lại; `capped` để màn nói rõ là đã kéo. */
export function setText(lines: readonly ReqLine[], key: string, text: string, f: Fmt): { lines: ReqLine[]; capped: ReqLine | null } {
  let capped: ReqLine | null = null;
  const next = lines.map((l) => {
    if (l.key !== key) return l;
    const n = readStock(text, f), max = maxOf(lines, l, f), over = n !== null && Q(n) > Q(max), x = { ...l, text: over ? showQty(max, f) : text };
    if (over) capped = x;
    return x;
  });
  return { lines: next, capped };
}
export function setUnit(lines: readonly ReqLine[], key: string, unit: string, f: Fmt) {
  const next = lines.map((l) => (l.key === key ? { ...l, unit } : l));
  return setText(next, key, next.find((l) => l.key === key)?.text ?? '', f);
}
export type Picked = { lines: ReqLine[] } | { error: 'out' | 'full' };
/** Hết tồn hoặc các dòng cùng mã đã đủ tồn thì báo; mã đã có mà không cho trùng thì cộng 1 vào dòng đầu. */
export function pickItem(lines: readonly ReqLine[], p: RequestItem, allowDup: boolean, key: string, f: Fmt): Picked {
  if (signQty(p.qty) <= 0) return { error: 'out' };
  const had = allowDup ? undefined : lines.find((l) => l.item_id === p.item_id);
  if (had) {
    const fresh = lines.map((l) => (l.item_id === p.item_id ? { ...l, stock: p.qty } : l)), first = fresh.find((l) => l.key === had.key)!, want = sumQty([readStock(had.text, f) ?? '0', '1']);
    if (Q(want) > Q(maxOf(fresh, first, f))) return { error: 'full' };
    return { lines: fresh.map((l) => (l.key === had.key ? { ...l, text: showQty(want, f) } : l)) };
  }
  const line = newLine(p, key, '1');
  return Q(maxOf(lines, line, f)) < Q('1') ? { error: 'full' } : { lines: [...lines, line] };
}
export const lineValue = (l: ReqLine, f: Fmt): string | null => { const u = l.units.find((x) => x.unit === l.unit), n = readStock(l.text, f); return u?.price === undefined || n === null ? null : fromScaled((Q(n) * toScaled(u.price, SCALE.money)) / 10n ** BigInt(SCALE.qty), SCALE.money); };

export interface Head { text: string; to: Receive | null; partner_code: string; partner_name: string; reason: string; note: string }
export const EMPTY_HEAD: Head = { text: '', to: null, partner_code: '', partner_name: '', reason: '', note: '' };
/** Chi nhánh mang mã của nó; kho tổng không thuộc chi nhánh nào thì mang mã kho. */
export const codeOf = (r: Receive): string => r.chi_nhanh ?? r.kho;
export const placeLabel = (r: Receive): string => (r.chi_nhanh === null ? r.kho : `${r.chi_nhanh} - ${r.kho}`);
export const resolvePlace = (all: readonly Receive[], raw: string): Receive | null => { const x = raw.trim(); return !x ? null : (all.find((r) => placeLabel(r) === x) ?? all.find((r) => codeOf(r).toUpperCase() === x.toUpperCase()) ?? null); };
export const findPlaces = (all: readonly Receive[], text: string): Receive[] => { const words = fold(text).split(/\s+/).filter(Boolean); return all.filter((r) => words.every((w) => fold(placeLabel(r)).includes(w))); };

export type Problem = { key: 'dn_over' | 'dn_bad_qty'; skus: string } | { key: 'dn_bad_place' | 'dn_need_place' | 'dn_need_line' };
export function problemOf(h: Head, lines: readonly ReqLine[], f: Fmt): Problem | null {
  const bad = lines.filter((l) => baseOf(l, f) === null), over = lines.filter((l) => { const n = readStock(l.text, f); return n !== null && Q(n) > Q(maxOf(lines, l, f)); }), skus = (x: ReqLine[]) => [...new Set(x.map((l) => l.sku))].join(', ');
  if (bad.length) return { key: 'dn_bad_qty', skus: skus(bad) };
  if (over.length) return { key: 'dn_over', skus: skus(over) };
  if (h.text.trim() && !h.to) return { key: 'dn_bad_place' };
  if (!h.to) return { key: 'dn_need_place' };
  return lines.some((l) => signQty(baseOf(l, f) ?? '0') > 0) ? null : { key: 'dn_need_line' };
}
export const bodyOf = (branch: string | null, h: Head, lines: readonly ReqLine[], f: Fmt): RequestBody => ({
  ...(branch === null ? {} : { chi_nhanh: branch }), ...(h.to?.chi_nhanh != null ? { to_chi_nhanh: h.to.chi_nhanh } : {}), ...(h.to?.chi_nhanh === null ? { to_kho: h.to.kho } : {}),
  partner_code: h.partner_code, partner_name: h.partner_name, reason_code: h.reason, note: h.note.trim(),
  lines: lines.map((l) => ({ l, qty: baseOf(l, f) ?? '0' })).filter((x) => signQty(x.qty) > 0)
    .map(({ l, qty }) => ({ line_key: l.key, item_id: l.item_id, qty, note: l.note.trim(), ...(l.lot_no ? { lot_no: l.lot_no, ...(l.exp_date === undefined ? {} : { exp_date: l.exp_date }) } : {}) })),
});
/** Phiếu đang sửa ⇒ form. Tồn, ĐVT, giá lấy lại theo lúc mở; mặt hàng đã ngừng dùng thì tồn 0 để người sửa phải bỏ dòng. */
export function fromRequest(r: StockRequest, all: readonly Receive[], items: readonly RequestItem[], f: Fmt): { head: Head; lines: ReqLine[] } {
  const to = all.find((x) => (r.to_branch === null ? x.chi_nhanh === null && x.kho === r.to_kho : x.chi_nhanh === r.to_branch)) ?? null, by = new Map(items.map((x) => [x.item_id, x]));
  return {
    head: { text: to ? placeLabel(to) : [r.to_branch, r.to_kho].filter(Boolean).join(' - '), to, partner_code: r.partner_code, partner_name: r.partner_name, reason: r.reason_code, note: r.note },
    lines: r.lines.map((l) => newLine(by.get(l.item_id) ?? { item_id: l.item_id, sku: l.sku, name: l.name, unit: l.unit, qty: '0', barcodes: [], price: '0', units: [] }, l.line_key, showQty(l.qty_base, f), { note: l.note, ...(l.lot_no ? { lot_no: l.lot_no, exp_date: l.exp_date ?? null } : {}) })),
  };
}
