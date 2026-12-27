// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 07:13 PM Johnny Chu - Chu Hoàng Anh] L4-MAN-DM — MODEL thuần: tệp mẫu và đọc tệp nhập của phiếu đăng ký tồn max. PORT open-pos@104b3075:react/src/features/thietLap/maxRequest.ts (findCols, parseExistingSheet, parseNewSheet, existingTemplate, newTemplate).
import type { ShellT } from '@bizcity/web-shell/i18n-core';
import { showQty, type Fmt } from '../sale/money';
import { rowOf, type HaveRow, type NewRow } from './max';
import type { MaxKind, Suggest } from './max-api';
import { importQty } from './request-import';
import { fold } from './rows';
import type { Cell } from './sheet';

export type Col = 'sku' | 'name' | 'ncc' | 'unit' | 'pack' | 'max' | 'note';
const COLS: Record<MaxKind, readonly { k: Col; label: string; must?: true; names: readonly string[] }[]> = {
  existing: [{ k: 'sku', label: 'st_sku', must: true, names: ['ma hang', 'ma sku', 'sku'] }, { k: 'name', label: 'st_name', names: ['ten hang', 'ten'] }, { k: 'max', label: 'mx_want', must: true, names: ['max de nghi', 'max moi', 'max'] }, { k: 'note', label: 'st_note', names: ['ghi chu'] }],
  new_item: [{ k: 'name', label: 'st_name', must: true, names: ['ten hang', 'ten san pham', 'ten'] }, { k: 'ncc', label: 'mx_ncc', names: ['ma hang ncc / barcode', 'ma ncc / barcode', 'ma hang ncc', 'barcode ncc', 'barcode'] }, { k: 'unit', label: 'st_unit_short', names: ['dvt', 'don vi tinh'] },
    { k: 'pack', label: 'mx_pack', names: ['quy cach'] }, { k: 'max', label: 'mx_max_shop', must: true, names: ['max shop', 'max'] }, { k: 'note', label: 'st_note', names: ['ghi chu'] }],
};
export const colsOf = (kind: MaxKind) => COLS[kind];
export type RowError = 'mx_i_no_sku' | 'mx_i_dup' | 'mx_i_unknown' | 'mx_i_max' | 'mx_i_bad' | 'mx_i_no_name' | 'mx_i_pack';
export interface ImportRow { row: number; v: Record<Col, string>; errors: RowError[] }

const head = (s: string) => fold(s).replace(/\s*\*$/, '').trim();
/** Tiêu đề nằm trong 20 dòng đầu; thiếu cột bắt buộc ⇒ null. Dòng trống bỏ qua. Ô số đọc được thì đưa về chữ số thập phân. */
export function readMax(kind: MaxKind, table: readonly (readonly string[])[]): ImportRow[] | null {
  const cols = COLS[kind], find = (r: readonly string[]) => cols.map((c) => r.findIndex((x) => c.names.includes(head(x))));
  const at = table.slice(0, 20).findIndex((r) => { const i = find(r); return cols.every((c, j) => !c.must || i[j]! >= 0); });
  if (at < 0) return null;
  const pos = find(table[at]!), seen = new Set<string>();
  return table.slice(at + 1).flatMap((cells, i): ImportRow[] => {
    const v = { sku: '', name: '', ncc: '', unit: '', pack: '', max: '', note: '' } as Record<Col, string>, errors: RowError[] = [];
    cols.forEach((c, j) => { v[c.k] = pos[j]! < 0 ? '' : (cells[pos[j]!] ?? '').trim(); });
    if (cols.every((c) => !v[c.k])) return [];
    const max = importQty(v.max), pack = importQty(v.pack), k = v.sku.toUpperCase();
    if (kind === 'new_item' && !v.name) errors.push('mx_i_no_name');
    if (kind === 'existing') { if (!v.sku) errors.push('mx_i_no_sku'); else if (seen.has(k)) errors.push('mx_i_dup'); seen.add(k); }
    if (!v.max) errors.push('mx_i_max'); else if (max === null) errors.push('mx_i_bad');
    if (v.pack && (pack === null || !/[1-9]/.test(pack))) errors.push('mx_i_pack');
    return [{ row: at + i + 2, v: { ...v, max: max ?? v.max, pack: pack ?? v.pack }, errors }];
  });
}
const by = (items: readonly Suggest[]) => new Map(items.map((x) => [x.sku.toUpperCase(), x]));
/** Mã không có trong danh mục là lỗi của dòng đó. */
export const checkSkus = (rows: readonly ImportRow[], items: readonly Suggest[]): ImportRow[] => { const m = by(items); return rows.map((r) => (r.v.sku && !m.has(r.v.sku.toUpperCase()) ? { ...r, errors: [...r.errors, 'mx_i_unknown'] } : r)); };
export const haveFrom = (rows: readonly ImportRow[], items: readonly Suggest[], f: Fmt): HaveRow[] => { const m = by(items); return rows.map((r) => rowOf(m.get(r.v.sku.toUpperCase())!, { text: showQty(r.v.max, f), note: r.v.note.slice(0, 300) })); };
export const newFrom = (rows: readonly ImportRow[], id: () => string, f: Fmt): NewRow[] => rows.map(({ v }) => ({ key: id(), name: v.name.slice(0, 300), ncc: v.ncc.slice(0, 64), unit: v.unit.slice(0, 32), pack: v.pack && showQty(v.pack, f), text: showQty(v.max, f), note: v.note.slice(0, 300) }));
export const templateRows = (kind: MaxKind, t: ShellT): Cell[][] => [COLS[kind].map((c) => `${t(c.label)}${c.must ? ' *' : ''}`),
  ...(kind === 'existing' ? [['100021001', t('mx_i_eg_name'), { n: '45' }, t('mx_i_eg_note')]] : [[t('mx_i_eg_a'), '8930000000012', t('mx_i_eg_unit'), { n: '24' }, { n: '12' }, t('mx_i_eg_new')], [t('mx_i_eg_b'), '', t('mx_i_eg_unit'), '', { n: '6' }, '']])];
