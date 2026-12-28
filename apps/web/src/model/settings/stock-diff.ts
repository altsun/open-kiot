// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 02:02 AM Johnny Chu - Chu Hoàng Anh] L4-LECH-TON — MODEL mục Chênh lệch tồn: hợp đồng API, đọc bảng dán từ bảng tính.
import type { KeyedCall } from '../http';

export interface DiffLine { item_id: string; sku: string; name: string; unit: string; expected: string; on_hand: string; diff: string; note: string }
export interface DiffState { blocked: boolean; reason: 'off' | 'no_snapshot' | 'settled' | 'not_in_snapshot' | 'matched' | 'diff'; in_hours: boolean; hours: { from: string; to: string }; kho: string; branch: string;
  snapshot: { id: string; source: string; taken_at: string } | null; general_note: string; lines: DiffLine[] }
export interface DiffRule { enabled: boolean; scope: 'all' | 'selected'; branches: string[]; all_day: boolean; by: string; changed_at: string | null }
export interface RefRow { kho: string; sku: string; qty: string }
export interface RefUpload { source: string; taken_at: string; lines: RefRow[] }
export interface RefLoaded { snapshot_id: string; line_count: number; khos: string[]; unknown: string[] }
const LONG = { timeoutMs: 60_000 };
export const stockDiffApi = (call: KeyedCall) => ({
  state: (quay: string) => call('kiot.stock-diff.state', { quay }, { timeoutMs: 20_000 }) as Promise<DiffState>,
  note: (b: { quay: string; snapshot_id: string; item_id: string; note: string }, key: string) => call('kiot.stock-diff.note', b, { key, timeoutMs: 20_000 }),
  settle: (quay: string, snapshot_id: string, key: string) => call('kiot.stock-diff.settle', { quay, snapshot_id }, { key, ...LONG }) as Promise<{ count_id: string; line_count: number }>,
  rule: () => call('kiot.stock-diff-rule.get', {}, { timeoutMs: 10_000 }) as Promise<DiffRule>,
  setRule: (r: Pick<DiffRule, 'enabled' | 'scope' | 'branches' | 'all_day'>, key: string) => call('kiot.stock-diff-rule.set', r, { key, timeoutMs: 20_000 }) as Promise<DiffRule>,
  upload: (b: RefUpload, key: string) => call('kiot.stock-diff.upload', { ...b }, { key, ...LONG }) as Promise<RefLoaded>,
});
export type StockDiffApi = ReturnType<typeof stockDiffApi>;

export const readCodes = (text: string): string[] => [...new Set(text.toUpperCase().split(/[\s,;]+/).filter(Boolean))];
/** Số trong ô bảng tính: "1.234,5", "1,234.5", "-3", "12". Một dấu duy nhất đứng trước đúng ba chữ số thì không rõ là nghìn hay lẻ ⇒ không nhận. */
export function readQty(text: string): string | null {
  const s = text.trim(), dot = s.lastIndexOf('.'), comma = s.lastIndexOf(',');
  if (!/^-?\d[\d.,]*$/.test(s)) return null;
  const seps = s.replace(/[^.,]/g, ''), last = Math.max(dot, comma);
  let out = s;
  if (seps.length === 1) { if (/[.,]\d{3}$/.test(s) && !/^-?0[.,]/.test(s)) return null; out = s.replace(',', '.'); }
  else if (seps.length > 1) {
    const same = new Set(seps).size === 1, whole = same ? s : s.slice(0, last);
    if (!/^-?\d{1,3}([.,]\d{3})+$/.test(whole)) return null;
    out = whole.replace(/[.,]/g, '') + (same ? '' : `.${s.slice(last + 1)}`);
  }
  return /^-?\d{1,14}(\.\d{1,4})?$/.test(out) ? out : null;
}
/** Mỗi dòng: kho, mã hàng, số lượng, cách nhau bằng tab (hoặc dấu chấm phẩy). Dòng đầu không có số ở cột ba là dòng tiêu đề. */
export function readRef(text: string): { rows: RefRow[]; bad: { row: number; text: string }[] } {
  const rows: RefRow[] = [], bad: { row: number; text: string }[] = [], seen = new Set<string>();
  text.split(/\r?\n/).forEach((raw, i) => {
    if (!raw.trim()) return;
    const [kho = '', sku = '', so = ''] = raw.split(raw.includes('\t') ? '\t' : ';').map((x) => x.trim()), qty = readQty(so), k = `${kho.toUpperCase()}|${sku.toUpperCase()}`;
    if (i === 0 && !/\d/.test(so)) return;
    if (!/^[A-Z0-9_.-]{1,20}$/i.test(kho) || !sku || sku.length > 64 || qty === null || seen.has(k)) { bad.push({ row: i + 1, text: raw.trim().replace(/\t/g, ' | ').slice(0, 80) }); return; }
    seen.add(k); rows.push({ kho: kho.toUpperCase(), sku, qty });
  });
  return { rows, bad };
}
