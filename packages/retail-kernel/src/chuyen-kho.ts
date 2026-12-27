// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer kernel
// [2026-12-27 11:48 AM Johnny Chu - Chu Hoàng Anh] L4-CHUYEN-KHO — phiếu chuyển kho (thuần, không I/O): bước được phép theo trạng thái, số còn chờ, một lần nhận.
//   Nguồn: open-ketoan@e387cf7f4 apps/api/src/phan-he/kho/phieu-chuyen-kho.ts receiveTransfer:756, unreceiveTransfer:1011, rejectTransfer:1042, cancelTransfer:1052, lyDoKhongDuyetXuat:218;
//   open-pos@104b3075 react/src/api/khoChuyenKetoan.ts (dòng không gửi = nhận đủ, chữ trạng thái). Số lượng là chuỗi theo ĐVT nhỏ nhất, bigint 4 số lẻ.
import { fromScaled, SCALE, toScaled } from './decimal.js';

export type TransferStatus = 'draft' | 'shipped' | 'receiving' | 'received' | 'rejected' | 'cancelled';
export type TransferStep = 'edit' | 'ship' | 'receive' | 'unreceive' | 'reject' | 'cancel';
export class TransferRuleError extends Error {
  constructor(readonly code: string, message: string, readonly kind: 'state' | 'input' = 'input') { super(message); this.name = 'TransferRuleError'; }
}

const ALLOWED: Record<TransferStep, readonly TransferStatus[]> = {
  edit: ['draft'], ship: ['draft'], receive: ['shipped', 'receiving'], unreceive: ['receiving', 'received'], reject: ['shipped'], cancel: ['draft', 'shipped', 'receiving', 'received'],
};
export const canStep = (s: TransferStatus, step: TransferStep): boolean => ALLOWED[step].includes(s);

const CLOSED: Partial<Record<TransferStatus, string>> = { cancelled: 'Phiếu đã huỷ', rejected: 'Phiếu đã bị từ chối' };
/** Chặn bước sai trạng thái, nói rõ phải làm gì trước. */
export function assertStep(s: TransferStatus, step: TransferStep): void {
  if (canStep(s, step)) return;
  const why = CLOSED[s]
    ?? (step === 'receive' ? (s === 'draft' ? 'Phiếu nháp: bên xuất chưa duyệt xuất' : 'Phiếu đã nhận đủ: sửa số nhận thì bỏ nhận lần cuối rồi nhận lại')
      : step === 'reject' ? (s === 'draft' ? 'Phiếu nháp: bên xuất chưa duyệt xuất' : 'Phiếu đã nhận: bỏ xác nhận nhận trước rồi mới từ chối')
        : step === 'unreceive' ? 'Phiếu chưa nhận' : step === 'ship' ? 'Chỉ duyệt xuất phiếu nháp' : 'Chỉ sửa được phiếu nháp');
  throw new TransferRuleError('TRANSFER_STATE', why, 'state');
}

/** Người lập và người sửa gần nhất không tự duyệt xuất phiếu nháp. */
export function shipBlockedFor(d: { createdBy: string; editedBy: string }, actor: string): string | null {
  if (d.createdBy === actor) return 'Bạn là người lập phiếu này: nhờ người khác duyệt xuất';
  return d.editedBy === actor ? 'Bạn là người sửa phiếu gần nhất: nhờ người khác duyệt xuất' : null;
}

export interface QtyLine { lineKey: string; qty: string }
const big = (s: string) => toScaled(s, SCALE.qty);
const out = (v: bigint) => fromScaled(v, SCALE.qty);

/** Số còn chờ nhận từng dòng = xuất − các lần nhận còn hiệu lực. */
export function pendingQty(lines: readonly QtyLine[], received: readonly QtyLine[]): Map<string, string> {
  const left = new Map(lines.map((l) => [l.lineKey, big(l.qty)]));
  for (const r of received) left.set(r.lineKey, (left.get(r.lineKey) ?? 0n) - big(r.qty));
  return new Map([...left].map(([k, v]) => [k, out(v)]));
}

/** Trạng thái của phiếu đã xuất theo số còn chờ. */
export function statusOf(lines: readonly QtyLine[], received: readonly QtyLine[]): 'shipped' | 'receiving' | 'received' {
  if (!received.length) return 'shipped';
  return [...pendingQty(lines, received).values()].every((q) => big(q) === 0n) ? 'received' : 'receiving';
}

/** Một lần nhận: dòng không gửi = nhận hết phần còn chờ; không vượt số còn chờ; phải có ít nhất một dòng > 0. */
export function planReceipt(lines: readonly QtyLine[], received: readonly QtyLine[], asked: readonly QtyLine[]): QtyLine[] {
  const pending = pendingQty(lines, received), want = new Map<string, bigint>();
  for (const a of asked) {
    if (!pending.has(a.lineKey)) throw new TransferRuleError('LINE_UNKNOWN', `Dòng ${a.lineKey} không có trong phiếu`);
    if (want.has(a.lineKey)) throw new TransferRuleError('LINE_DUPLICATE', `Dòng ${a.lineKey} gửi hai lần`);
    want.set(a.lineKey, big(a.qty));
  }
  const plan: QtyLine[] = [];
  for (const l of lines) {
    const left = big(pending.get(l.lineKey)!), q = want.get(l.lineKey) ?? left;
    if (q < 0n) throw new TransferRuleError('QTY_INVALID', `Dòng ${l.lineKey}: số nhận không được âm`);
    if (q > left) throw new TransferRuleError('OVER_RECEIPT', `Dòng ${l.lineKey}: số nhận (${out(q)}) lớn hơn số còn chờ (${out(left)})`);
    if (q > 0n) plan.push({ lineKey: l.lineKey, qty: out(q) });
  }
  if (!plan.length) throw new TransferRuleError('NOTHING_RECEIVED', 'Chưa có số nhận: ghi số thực nhận của ít nhất một dòng');
  return plan;
}

/** Chữ trạng thái theo phía đang xem (khoChuyenKetoan.ts:33). "receiving" có từ Kế toán mới hơn, màn open-pos chưa có chữ. */
export function transferLabel(s: TransferStatus, side: 'in' | 'out'): { label: string; tone: 'info' | 'warning' | 'success' | 'danger' } {
  switch (s) {
    case 'draft': return { label: 'Nháp', tone: 'info' };
    case 'shipped': return side === 'in' ? { label: 'Chờ nhận', tone: 'warning' } : { label: 'Đang chuyển', tone: 'info' };
    case 'receiving': return { label: 'Đang nhận', tone: 'warning' };
    case 'received': return { label: 'Đã nhận', tone: 'success' };
    case 'rejected': return { label: 'Bị từ chối', tone: 'danger' };
    default: return { label: 'Đã huỷ', tone: 'danger' };
  }
}
