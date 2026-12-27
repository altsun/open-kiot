// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 06:26 PM Johnny Chu - Chu Hoàng Anh] L4-MAN-DN — MODEL thuần: đọc bảng nhập đề nghị điều chuyển, đối chiếu mã và tồn. PORT open-pos@104b3075:react/src/features/khoChuyen/requestForm.ts (parseImportSheet, importNumber, importDate, resolveImport).
import { fromScaled, SCALE, toScaled } from '@open-kiot/retail-kernel';
import { showQty, sumQty, type Fmt } from '../sale/money';
import { baseOf, newLine, type ReqLine } from './request';
import type { RequestItem } from './request-api';
import { fold } from './rows';

export interface ImportRow { row: number; sku: string; name: string; qty: string; unit: string; note: string; lot_no: string; exp_date: string; error: '' | 'dn_i_no_sku' | 'dn_i_bad_qty' | 'dn_i_bad_date' }
const head = (s: string) => fold(s).replace(/[^a-z0-9]/g, '');
const NAMES = { sku: ['mahang', 'sku', 'mahanghoa', 'barcode'], name: ['tenhang', 'tensanpham', 'tenhh'], qty: ['soluong', 'sl'], unit: ['donvi', 'dvt', 'dvtcb'], note: ['ghichu', 'note'], lot: ['solo', 'lotno'], exp: ['handung', 'hsd', 'expdate'] };

/** "1.500,5", "1,5", "1500.5" ⇒ chữ số thập phân; số Excel tính ra lệch ở số lẻ thứ 9 thì về 4 số lẻ; không đọc được ⇒ null. */
export function importQty(v: string): string | null {
  const raw = v.replace(/\s/g, ''), s = raw.includes(',') && raw.includes('.') ? raw.replaceAll('.', '').replace(',', '.') : raw.replace(',', '.');
  if (!/^\d{1,14}(\.\d+)?$/.test(s)) return null;
  const near = Number(s).toFixed(SCALE.qty);
  return Math.abs(Number(s) - Number(near)) > 1e-7 ? null : fromScaled(toScaled(/\.\d{5}/.test(s) ? near : s, SCALE.qty), SCALE.qty);
}
/** dd/mm/yyyy, yyyy-mm-dd, hoặc số ngày của Excel ⇒ yyyy-mm-dd; trống ⇒ ''; ngày không có thật ⇒ null. */
export function importDate(v: string): string | null {
  const s = v.trim(), m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(s);
  if (!s) return '';
  const d = m ? `${m[3]}-${m[2]!.padStart(2, '0')}-${m[1]!.padStart(2, '0')}` : /^\d{5}$/.test(s) ? new Date(Date.UTC(1899, 11, 30) + Number(s) * 86_400_000).toISOString().slice(0, 10) : s;
  return /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(d)) && new Date(d).toISOString().slice(0, 10) === d ? d : null;
}
/** Dòng đầu là tiêu đề; thiếu cột Mã hàng hoặc Số lượng ⇒ null. Dòng trống bỏ qua. */
export function readImport(table: readonly (readonly string[])[]): ImportRow[] | null {
  const heads = (table[0] ?? []).map(head), col = Object.fromEntries(Object.entries(NAMES).map(([k, names]) => [k, heads.findIndex((h) => names.includes(h))])) as Record<keyof typeof NAMES, number>;
  if (col.sku < 0 || col.qty < 0) return null;
  return table.slice(1).flatMap((cells, i): ImportRow[] => {
    const at = (k: keyof typeof NAMES) => (col[k] < 0 ? '' : (cells[col[k]] ?? '').trim()), sku = at('sku'), qty = importQty(at('qty')), exp = importDate(at('exp'));
    if (!sku && !at('name') && !at('qty')) return [];
    return [{ row: i + 2, sku, name: at('name'), qty: qty ?? at('qty'), unit: at('unit'), note: at('note'), lot_no: at('lot'), exp_date: exp ?? at('exp'), error: !sku ? 'dn_i_no_sku' : qty === null || !/[1-9]/.test(qty) ? 'dn_i_bad_qty' : exp === null ? 'dn_i_bad_date' : '' }];
  });
}
export type Miss = { key: 'dn_i_unknown'; row: number; sku: string } | { key: 'dn_i_over'; sku: string; want: string; have: string };
/** Mỗi mã phải khớp đúng MỘT mặt hàng (mã hàng hoặc mã vạch); tổng cả lưới lẫn tệp không vượt tồn. Báo tối đa 5 lỗi, có lỗi thì không thêm dòng nào. */
export function matchImport(rows: readonly ImportRow[], lines: readonly ReqLine[], items: readonly RequestItem[], keepDup: boolean, id: () => string, f: Fmt): { lines: ReqLine[] } | { misses: Miss[] } {
  const same = (a: string, b: string) => a.trim().toUpperCase() === b.trim().toUpperCase(), misses: Miss[] = [], got: { r: ImportRow; p: RequestItem }[] = [];
  for (const r of rows) {
    const hit = items.filter((p) => [p.sku, ...p.barcodes].some((c) => same(c, r.sku)));
    if (hit.length === 1) got.push({ r, p: hit[0]! }); else misses.push({ key: 'dn_i_unknown', row: r.row, sku: r.sku });
  }
  for (const p of new Set(got.map((x) => x.p))) {
    const want = sumQty([...lines.filter((l) => l.item_id === p.item_id).map((l) => baseOf(l, f) ?? '0'), ...got.filter((x) => x.p === p).map((x) => x.r.qty)]);
    if (toScaled(want, SCALE.qty) > toScaled(p.qty, SCALE.qty)) misses.push({ key: 'dn_i_over', sku: p.sku, want: showQty(want, f), have: showQty(p.qty, f) });
  }
  if (misses.length) return { misses: misses.slice(0, 5) };
  const kept: { r: ImportRow; p: RequestItem }[] = [];
  for (const x of got) {
    // gộp dòng trùng mã; khác lô thì vẫn là hai dòng, không thì mất lô
    const had = keepDup ? undefined : kept.find((y) => y.p === x.p && y.r.lot_no === x.r.lot_no && y.r.exp_date === x.r.exp_date);
    if (had) had.r = { ...had.r, qty: sumQty([had.r.qty, x.r.qty]), note: [had.r.note, x.r.note].filter(Boolean).join('; ') }; else kept.push({ ...x });
  }
  return { lines: kept.map(({ r, p }) => newLine(p, id(), showQty(r.qty, f), { note: r.note, ...(r.lot_no ? { lot_no: r.lot_no, ...(r.exp_date ? { exp_date: r.exp_date } : {}) } : {}) })) };
}
