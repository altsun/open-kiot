// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer kernel
// [2026-12-27 01:39 PM Johnny Chu - Chu Hoàng Anh] L4-NHAT-KY — nhật ký thay đổi phiếu chuyển kho (thuần, không I/O): so hai bản chứng từ liền nhau ra việc đã làm và thay đổi trước → sau.
//   Nguồn: open-pos@104b3075 functions/ajax/class-tgs-pos-ajax-internal-transfer.php:61 describe_log (tiêu đề, tông màu, tóm tắt theo loại), react/src/features/khoChuyen/khoChuyen.ts DIFF_LABEL.
//   Kiot không có HTsoft nên các dòng "kế toán HTsoft sửa" không còn; việc làm ở Kiot có chữ riêng.
import type { TransferStatus } from './chuyen-kho.js';

export interface TransferShot {
  status: TransferStatus; note: string; close_reason?: string; lines: readonly { line_key: string; sku: string; qty_base: string; note: string; lot_no?: string; exp_date?: string | null }[];
  receipts: readonly { n: number; kind?: 'receipt' | 'settlement'; cancelled: boolean; note: string }[]; from_kho: string; to_kho: string;
}
export type TransferChangeKind = 'qty' | 'add' | 'remove' | 'line_note' | 'lot' | 'note' | 'kho';
export interface TransferChange { k: TransferChangeKind; sku: string; from: string; to: string }
export type TransferLogTone = 'green' | 'red' | 'amber' | 'blue';
const TITLE = {
  created: ['blue', 'Lập phiếu nháp'], created_shipped: ['blue', 'Lập phiếu và xuất kho'], edited: ['amber', 'Sửa phiếu nháp'], noted: ['amber', 'Sửa ghi chú'], shipped: ['green', 'Duyệt xuất kho'],
  received: ['green', 'Nhận đủ hàng'], received_short: ['amber', 'Nhận hàng, còn thiếu'], settled: ['amber', 'Lập biên bản chênh lệch'], unreceived: ['amber', 'Bỏ lần nhận cuối'], unsettled: ['amber', 'Bỏ biên bản cuối'],
  unshipped: ['amber', 'Quay lại chờ duyệt xuất'], restored: ['green', 'Khôi phục phiếu bị từ chối'],
  rejected: ['red', 'Bên nhận từ chối phiếu'], cancelled: ['red', 'Huỷ phiếu'],
} as const satisfies Record<string, readonly [TransferLogTone, string]>;
export type TransferLogEvent = keyof typeof TITLE;

/** Lô đã chọn của dòng; trống = tự động. [2026-12-27 03:37 PM Johnny Chu - Chu Hoàng Anh] L4-LO-CHON */
const lo = (l: { lot_no?: string; exp_date?: string | null }) => (l.lot_no ? `${l.lot_no}${l.exp_date ? ` · ${l.exp_date}` : ''}` : '');
/** Thay đổi trước → sau giữa hai bản: dòng thêm, bỏ, đổi số, đổi ghi chú; ghi chú phiếu; kho gửi, kho nhận. */
export function transferDiff(a: TransferShot | null, b: TransferShot): TransferChange[] {
  if (!a) return [];
  const out: TransferChange[] = [], cu = new Map(a.lines.map((l) => [l.line_key, l])), moi = new Set(b.lines.map((l) => l.line_key));
  if (a.from_kho !== b.from_kho || a.to_kho !== b.to_kho) out.push({ k: 'kho', sku: '', from: `${a.from_kho} → ${a.to_kho}`, to: `${b.from_kho} → ${b.to_kho}` });
  if (a.note !== b.note) out.push({ k: 'note', sku: '', from: a.note, to: b.note });
  for (const l of b.lines) {
    const o = cu.get(l.line_key);
    if (o && o.sku === l.sku) {
      if (o.qty_base !== l.qty_base) out.push({ k: 'qty', sku: l.sku, from: o.qty_base, to: l.qty_base });
      if (lo(o) !== lo(l)) out.push({ k: 'lot', sku: l.sku, from: lo(o), to: lo(l) });
      if (o.note !== l.note) out.push({ k: 'line_note', sku: l.sku, from: o.note, to: l.note });
    } else {
      if (o) out.push({ k: 'remove', sku: o.sku, from: o.qty_base, to: '' });
      out.push({ k: 'add', sku: l.sku, from: '', to: l.qty_base });
    }
  }
  for (const l of a.lines) if (!moi.has(l.line_key)) out.push({ k: 'remove', sku: l.sku, from: l.qty_base, to: '' });
  return out;
}

/** Việc đã làm giữa hai bản liền nhau. */
export function transferEvent(a: TransferShot | null, b: TransferShot): { event: TransferLogEvent; tone: TransferLogTone; title: string } {
  const song = (s: TransferShot) => s.receipts.filter((r) => !r.cancelled), ra = (event: TransferLogEvent) => ({ event, tone: TITLE[event][0], title: TITLE[event][1] });
  if (!a) return ra(b.status === 'draft' ? 'created' : 'created_shipped');
  if (b.status !== a.status && (b.status === 'cancelled' || b.status === 'rejected')) return ra(b.status);
  if (a.status === 'shipped' && b.status === 'draft') return ra('unshipped');
  if (a.status === 'rejected' && b.status === 'shipped') return ra('restored');
  if (a.status === 'draft') return ra(b.status !== 'draft' ? 'shipped' : transferDiff(a, b).every((d) => d.k === 'note' || d.k === 'line_note') ? 'noted' : 'edited');
  const x = song(a), y = song(b), cuoi = (ds: typeof x) => ds.reduce((m, r) => (r.n > m.n ? r : m));
  if (y.length > x.length) return ra(cuoi(y).kind === 'settlement' ? 'settled' : b.status === 'received' ? 'received' : 'received_short');
  if (y.length < x.length) return ra(cuoi(x).kind === 'settlement' ? 'unsettled' : 'unreceived');
  return ra('noted');
}
const SUM: Record<TransferChangeKind, string> = { kho: 'Đổi kho', note: 'Đổi ghi chú phiếu', qty: 'Đổi SL # dòng', lot: 'Đổi lô # dòng', add: 'Thêm # dòng', remove: 'Bỏ # dòng', line_note: 'Đổi ghi chú # dòng' };
/** Tóm tắt theo loại thay đổi, như trang cũ. */
export const diffSummary = (ds: readonly TransferChange[]): string =>
  (Object.keys(SUM) as TransferChangeKind[]).map((k) => [k, ds.filter((d) => d.k === k).length] as const).filter(([, n]) => n).map(([k, n]) => SUM[k].replace('#', String(n))).join(' · ');
