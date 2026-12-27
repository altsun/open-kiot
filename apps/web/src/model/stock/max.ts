// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 07:13 PM Johnny Chu - Chu Hoàng Anh] L4-MAN-DM — MODEL thuần của màn Đăng ký tồn max: dòng soạn, câu gợi ý từng dòng, gộp dòng, dòng gửi đi, câu chặn, Excel. PORT open-pos@104b3075:react/src/features/thietLap/maxRequest.ts.
import { sameQty } from '@open-kiot/retail-kernel';
import type { ShellT } from '@bizcity/web-shell/i18n-core';
import { showQty, type Fmt } from '../sale/money';
import { readStock } from './lines';
import type { BodyLine, MaxDoc, MaxKind, MaxLine, MaxRow, Suggest } from './max-api';
import { signQty } from './rows';
import { num, type Cell } from './sheet';

/** Hàng có sẵn. `text` = ô Max đề nghị; `pin` = dòng tải từ gợi ý của shop: xoá trắng vẫn giữ dòng. */
export interface HaveRow { key: string; item_id: string; sku: string; name: string; unit: string; current: string | null; suggested: string | null; avg: string | null; days: number | null; text: string; note: string; pin: boolean }
/** Hàng mới. `base` = dòng của phiếu đang sửa: giữ mã đã gắn và số của chi nhánh khác. */
export interface NewRow { key: string; name: string; ncc: string; unit: string; pack: string; text: string; note: string; base?: MaxLine | undefined }

export const rowOf = (s: Suggest, more: Partial<Pick<HaveRow, 'text' | 'note' | 'pin'>> = {}): HaveRow => ({ key: s.item_id, item_id: s.item_id, sku: s.sku, name: s.name, unit: s.unit, current: s.current_max, suggested: s.suggested_max, avg: s.avg_per_day, days: s.window_days, text: '', note: '', pin: false, ...more });
export const emptyNew = (key: string): NewRow => ({ key, name: '', ncc: '', unit: '', pack: '', text: '', note: '' });
const mine = (l: MaxLine, shop: string) => l.cells.find((c) => c.chi_nhanh === shop)?.proposed_max ?? null;
/** Phiếu nháp ⇒ dòng soạn; `now` là định mức và tốc độ bán lúc mở để sửa. */
export const haveRows = (d: MaxDoc, now: readonly Suggest[], f: Fmt): HaveRow[] => d.lines.map((l) => {
  const s = now.find((x) => x.item_id === l.item_id), text = showQty(mine(l, d.chi_nhanh) ?? '0', f);
  return s ? rowOf(s, { text, note: l.note }) : { key: l.item_id ?? l.line_key, item_id: l.item_id ?? '', sku: l.sku, name: l.name, unit: l.unit, current: l.current_max, suggested: l.suggested_max, avg: l.avg_per_day, days: null, text, note: l.note, pin: false };
});
export const newRows = (d: MaxDoc, f: Fmt): NewRow[] => d.lines.map((l) => ({ key: l.line_key, name: l.name, ncc: l.ncc_sku, unit: l.unit, pack: l.pack === null ? '' : showQty(l.pack, f), text: mine(l, d.chi_nhanh) === null ? '' : showQty(mine(l, d.chi_nhanh)!, f), note: l.note, base: l }));

/** Mã đã có thì giữ số và ghi chú đang gõ, lấy số liệu mới. */
export function mergeRows(cur: readonly HaveRow[], add: readonly HaveRow[]): HaveRow[] {
  const out = new Map(cur.map((r) => [r.item_id, r]));
  for (const r of add) { const c = out.get(r.item_id); out.set(r.item_id, c ? { ...r, text: c.text || r.text, note: c.note || r.note, pin: c.pin || r.pin } : r); }
  return [...out.values()];
}
const typed = (r: HaveRow) => r.text.trim() !== '' || r.note.trim() !== '';
/** Bảng xổ: dòng đã gõ lên trước, còn lại theo thứ tự máy chủ (bán nhiều trước). */
export function foundRows(found: readonly Suggest[], cur: readonly HaveRow[]): HaveRow[] {
  const by = new Map(cur.map((r) => [r.item_id, r])), all = found.map((s) => { const c = by.get(s.item_id); return c ? { ...rowOf(s), text: c.text, note: c.note, pin: c.pin } : rowOf(s); });
  return [...all.filter(typed), ...all.filter((r) => !typed(r))];
}
/** Gõ ở bảng xổ là vào phiếu ngay; xoá trắng cả hai ô thì bỏ dòng, trừ dòng tải từ gợi ý. */
export function typeRow(cur: readonly HaveRow[], r: HaveRow): HaveRow[] {
  const had = cur.some((x) => x.item_id === r.item_id);
  if (!typed(r) && !r.pin) return cur.filter((x) => x.item_id !== r.item_id);
  return had ? cur.map((x) => (x.item_id === r.item_id ? { ...x, text: r.text, note: r.note } : x)) : [...cur, r];
}

export interface Hint { key: 'mx_h_none' | 'mx_h_bad' | 'mx_h_same' | 'mx_h_new' | 'mx_h_change'; from: string; to: string }
/** Trống thì bỏ qua; gõ sai thì báo; bằng max hiện tại (chưa có là 0) thì bỏ qua; còn lại là sẽ gửi. */
export function hintOf(r: Pick<HaveRow, 'text' | 'current'>, f: Fmt): Hint {
  if (r.text.trim() === '') return { key: 'mx_h_none', from: '', to: '' };
  const to = readStock(r.text, f);
  if (to === null) return { key: 'mx_h_bad', from: '', to: '' };
  return { key: sameQty(to, r.current ?? '0') ? 'mx_h_same' : r.current === null ? 'mx_h_new' : 'mx_h_change', from: r.current ?? '0', to };
}
export const sends = (h: Hint): boolean => h.key === 'mx_h_new' || h.key === 'mx_h_change';

export type NewError = 'mx_e_name' | 'mx_e_max' | 'mx_e_bad' | 'mx_e_pack';
const blank = (r: NewRow) => [r.name, r.ncc, r.unit, r.pack, r.text, r.note].every((x) => x.trim() === '');
/** Lỗi của một dòng hàng mới; dòng trống bỏ qua. */
export function newErrors(r: NewRow, f: Fmt): NewError[] {
  if (blank(r)) return [];
  const pack = r.pack.trim() === '' ? '1' : readStock(r.pack, f);
  return [...(r.name.trim() ? [] : ['mx_e_name' as const]), ...(r.text.trim() === '' ? ['mx_e_max' as const] : readStock(r.text, f) === null ? ['mx_e_bad' as const] : []), ...(pack === null || signQty(pack) === 0 ? ['mx_e_pack' as const] : [])];
}

export type Problem = { key: 'mx_p_bad'; sku: string; more: number } | { key: 'mx_p_new'; n: number; errors: NewError[]; more: number } | { key: 'mx_p_none' | 'mx_p_empty' | 'mx_p_many' };
export const MAX_LINES = 1000;
export function haveBody(rows: readonly HaveRow[], f: Fmt): { lines: BodyLine[] } | { problem: Problem } {
  const all = rows.map((r) => ({ r, h: hintOf(r, f) })), bad = all.filter((x) => x.h.key === 'mx_h_bad'), go = all.filter((x) => sends(x.h));
  if (bad.length) return { problem: { key: 'mx_p_bad', sku: bad[0]!.r.sku, more: bad.length - 1 } };
  if (go.length === 0) return { problem: { key: 'mx_p_none' } };
  return go.length > MAX_LINES ? { problem: { key: 'mx_p_many' } } : { lines: go.map(({ r, h }) => ({ line_key: r.key, item_id: r.item_id, max: h.to, note: r.note.trim() })) };
}
export function newBody(rows: readonly NewRow[], shop: string, f: Fmt): { lines: BodyLine[] } | { problem: Problem } {
  const bad = rows.map((r, i) => ({ n: i + 1, errors: newErrors(r, f) })).filter((x) => x.errors.length > 0), go = rows.filter((r) => !blank(r));
  if (bad.length) return { problem: { key: 'mx_p_new', ...bad[0]!, more: bad.length - 1 } };
  if (go.length === 0) return { problem: { key: 'mx_p_empty' } };
  return go.length > MAX_LINES ? { problem: { key: 'mx_p_many' } } : { lines: go.map((r) => {
    const others = (r.base?.cells ?? []).filter((c) => c.chi_nhanh !== shop).map((c) => ({ chi_nhanh: c.chi_nhanh, max: c.proposed_max }));
    return { line_key: r.key, name: r.name.trim(), unit: r.unit.trim(), ncc_sku: r.ncc.trim(), max: readStock(r.text, f)!, note: r.note.trim(), ...(r.pack.trim() ? { pack: readStock(r.pack, f)! } : {}), ...(r.base?.item_id ? { item_id: r.base.item_id } : {}), ...(others.length ? { cells: others } : {}) };
  }) };
}
/** Gửi duyệt thẳng từ phiếu nháp: đúng các dòng đang lưu. */
export const linesOf = (d: MaxDoc): BodyLine[] => d.lines.map((l) => {
  const others = d.kind === 'existing' ? [] : l.cells.filter((c) => c.chi_nhanh !== d.chi_nhanh).map((c) => ({ chi_nhanh: c.chi_nhanh, max: c.proposed_max }));
  return { line_key: l.line_key, max: mine(l, d.chi_nhanh) ?? '0', note: l.note, ...(l.item_id ? { item_id: l.item_id } : {}), ...(d.kind === 'existing' ? {} : { name: l.name, unit: l.unit, ncc_sku: l.ncc_sku, ...(l.pack ? { pack: l.pack } : {}) }), ...(others.length ? { cells: others } : {}) };
});
/** Chỉ nháp do chính mình lập mới có nút Sửa, Gửi, Huỷ. */
export const ownDraft = (d: Pick<MaxDoc, 'status' | 'mine'>): boolean => d.status === 'draft' && d.mine;

type When = (iso: string) => string;
export const listSheet = (rows: readonly MaxRow[], when: When, t: ShellT): Cell[][] => [
  ['mx_no', 'mx_kind', 'mx_title', 'fund_branch', 'ct_status', 'mx_lines', 'mx_by', 'mx_at', 'mx_updated', 'mx_approver', 'mx_approved_at'].map((k) => t(k)),
  ...rows.map((r) => [r.doc_no, t(`mx_k_${r.kind}`), r.title, r.chi_nhanh, r.status_label, num(String(r.line_count)), r.created_by_name, when(r.created_at), when(r.updated_at), r.approved_by_name ?? '', r.approved_at ? when(r.approved_at) : '']),
];
export const DETAIL: Record<MaxKind, readonly string[]> = { existing: ['st_sku', 'st_name', 'st_unit_short', 'mx_now', 'mx_suggest', 'mx_avg', 'mx_want', 'st_note', 'mx_applied'], new_item: ['st_name', 'mx_ncc', 'st_unit_short', 'mx_pack', 'mx_max_shop', 'mx_linked', 'st_note', 'mx_applied'] };
/** Ô của một dòng chi tiết, đúng thứ tự cột `DETAIL`. */
export function detailCells(d: Pick<MaxDoc, 'kind' | 'chi_nhanh'>, l: MaxLine, shop: string, t: ShellT): Cell[] {
  const c = l.cells.find((x) => x.chi_nhanh === shop) ?? l.cells.find((x) => x.chi_nhanh === d.chi_nhanh), done = l.cells.length > 0 && l.cells.every((x) => x.applied) ? 'x' : '', want = num(c ? (c.final_max ?? c.proposed_max) : null);
  return d.kind === 'existing' ? [l.sku, l.name, l.unit, num(l.current_max), num(l.suggested_max), num(l.avg_per_day), want, l.note, done] : [l.name, l.ncc_sku, l.unit, num(l.pack), want, l.sku || t('mx_wait_link'), l.note, done];
}
/** Hai dòng đầu phiếu, một dòng trống, rồi bảng. */
export const detailSheet = (d: MaxDoc, shop: string, t: ShellT): Cell[][] => [
  [t('mx_no'), d.doc_no, t('fund_branch'), d.chi_nhanh, t('ct_status'), d.status_label], [t('mx_title'), d.title, t('st_note'), d.note, t('mx_by'), d.created_by_name], [],
  DETAIL[d.kind].map((k) => t(k)), ...d.lines.map((l) => detailCells(d, l, shop, t)),
];
