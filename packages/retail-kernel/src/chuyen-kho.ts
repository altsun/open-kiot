// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer kernel
// [2026-12-27 11:48 AM Johnny Chu - Chu Hoàng Anh] L4-CHUYEN-KHO — phiếu chuyển kho (thuần, không I/O): bước được phép theo trạng thái, số còn chờ, một lần nhận.
//   Nguồn: open-ketoan@e387cf7f4 apps/api/src/phan-he/kho/phieu-chuyen-kho.ts receiveTransfer:756, unreceiveTransfer:1011, rejectTransfer:1042, cancelTransfer:1052, lyDoKhongDuyetXuat:218;
//   open-pos@104b3075 react/src/api/khoChuyenKetoan.ts (dòng không gửi = nhận đủ, chữ trạng thái). Số lượng là chuỗi theo ĐVT nhỏ nhất, bigint 4 số lẻ.
import { fromScaled, SCALE, toScaled } from './decimal.js';

export type TransferStatus = 'draft' | 'shipped' | 'receiving' | 'received' | 'rejected' | 'cancelled';
export type TransferStep = 'edit' | 'ship' | 'receive' | 'unreceive' | 'reject' | 'cancel' | 'return' | 'settle' | 'unship' | 'restore';
export class TransferRuleError extends Error {
  constructor(readonly code: string, message: string, readonly kind: 'state' | 'input' = 'input') { super(message); this.name = 'TransferRuleError'; }
}

const ALLOWED: Record<TransferStep, readonly TransferStatus[]> = {
  edit: ['draft'], ship: ['draft'], receive: ['shipped', 'receiving'], unreceive: ['receiving', 'received'], reject: ['shipped'], cancel: ['draft', 'shipped', 'receiving', 'received'],
  return: ['receiving', 'received'], settle: ['shipped', 'receiving'],
  unship: ['shipped'], restore: ['rejected'], // [2026-12-28 02:17 AM Johnny Chu - Chu Hoàng Anh] L4-CHUYEN-LAI — open-pos unapprove (bên gửi), restore (bên nhận)
};
export const canStep = (s: TransferStatus, step: TransferStep): boolean => ALLOWED[step].includes(s);

const CLOSED: Partial<Record<TransferStatus, string>> = { cancelled: 'Phiếu đã huỷ', rejected: 'Phiếu đã bị từ chối' };
/** Chặn bước sai trạng thái, nói rõ phải làm gì trước. */
export function assertStep(s: TransferStatus, step: TransferStep): void {
  if (canStep(s, step)) return;
  const why = step === 'restore' ? 'Chỉ khôi phục được phiếu đã bị từ chối' : CLOSED[s]
    ?? (step === 'unship' ? (s === 'draft' ? 'Phiếu đang chờ duyệt xuất' : 'Bên nhận đã nhận hàng: bên nhận bỏ nhận trước rồi mới quay lại chờ duyệt') : null)
    ?? (step === 'receive' ? (s === 'draft' ? 'Phiếu nháp: bên xuất chưa duyệt xuất' : 'Phiếu đã nhận đủ: sửa số nhận thì bỏ nhận lần cuối rồi nhận lại')
      : step === 'reject' ? (s === 'draft' ? 'Phiếu nháp: bên xuất chưa duyệt xuất' : 'Phiếu đã nhận: bỏ xác nhận nhận trước rồi mới từ chối')
        : step === 'unreceive' ? 'Phiếu chưa nhận' : step === 'return' ? 'Chỉ lập phiếu trả cho phiếu đã nhận hàng' : step === 'settle' ? (s === 'received' ? 'Phiếu không còn số chờ' : 'Chỉ lập biên bản cho phiếu đã xuất, đang chờ nhận')
          : step === 'ship' ? 'Chỉ duyệt xuất phiếu nháp' : 'Chỉ sửa được phiếu nháp');
  throw new TransferRuleError('TRANSFER_STATE', why, 'state');
}

/** Khoá dòng của một đợt xuất: đợt đầu là khoá dòng, đợt sau thêm tiền tố để chuyển động tồn không trùng. */
export const roundKey = (round: number, lineKey: string): string => (round <= 1 ? lineKey : `x${round}:${lineKey}`);
/** Khoá của đợt ngay trước; null = đây là đợt đầu hoặc khoá của lần nhận. */
export function previousRoundKey(key: string): string | null {
  const m = /^x(\d+):(.+)$/.exec(key);
  return m ? roundKey(Number(m[1]) - 1, m[2]!) : null;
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

// [2026-12-27 01:16 PM Johnny Chu - Chu Hoàng Anh] L4-TRA-THIEU — phần thiếu và hàng trả: biên bản chênh lệch cho số còn chờ, phiếu trả cho số đã nhận (phieu-chuyen-kho.ts returnTransfer:847, settleTransfer:911).
export type SettleCause = 'sender_short' | 'returned' | 'transit_loss' | 'liable' | 'norm_loss';
export const SETTLE_LABEL: Record<SettleCause, string> = { sender_short: 'Bên gửi giao thiếu', returned: 'Hàng quay về kho gửi', transit_loss: 'Mất, hỏng trên đường', liable: 'Quy trách nhiệm', norm_loss: 'Hao hụt trong định mức' };
/** Hàng chưa từng rời kho gửi hoặc đã quay về đó; ba nguyên nhân còn lại là mất hẳn. */
export const backToSender = (c: SettleCause): boolean => c === 'sender_short' || c === 'returned';

/** Các dòng nêu rõ số, mỗi dòng một lần, không vượt số còn lại. */
function takeWithin<T extends QtyLine>(left: ReadonlyMap<string, string>, asked: readonly T[], over: (key: string, q: string, left: string) => TransferRuleError): T[] {
  const seen = new Set<string>();
  return asked.map((a) => {
    const have = left.get(a.lineKey);
    if (have === undefined) throw new TransferRuleError('LINE_UNKNOWN', `Dòng ${a.lineKey} không có trong phiếu`);
    if (seen.has(a.lineKey)) throw new TransferRuleError('LINE_DUPLICATE', `Dòng ${a.lineKey} gửi hai lần`);
    seen.add(a.lineKey);
    if (big(a.qty) <= 0n) throw new TransferRuleError('QTY_INVALID', `Dòng ${a.lineKey}: số lượng phải lớn hơn 0`);
    if (big(a.qty) > big(have)) throw over(a.lineKey, out(big(a.qty)), have);
    return { ...a, qty: out(big(a.qty)) };
  });
}
/** Trả hàng đã nhận: mỗi dòng ≤ đã nhận − các phiếu trả còn hiệu lực. */
export function planReturn(lines: readonly QtyLine[], received: readonly QtyLine[], returned: readonly QtyLine[], asked: readonly QtyLine[]): QtyLine[] {
  const left = new Map(lines.map((l) => [l.lineKey, 0n]));
  for (const r of received) left.set(r.lineKey, (left.get(r.lineKey) ?? 0n) + big(r.qty));
  for (const r of returned) left.set(r.lineKey, (left.get(r.lineKey) ?? 0n) - big(r.qty));
  return takeWithin(new Map([...left].map(([k, v]) => [k, out(v)])), asked, (k, q, l) => new TransferRuleError('OVER_RETURN', `Dòng ${k}: chỉ còn ${l} đã nhận chưa trả, không trả ${q} được`));
}
/** Biên bản chênh lệch: mỗi dòng ≤ số còn chờ. Cả phiếu quay về kho gửi thì phải từ chối phiếu, không lập biên bản. */
export function planSettle<T extends QtyLine & { cause: SettleCause }>(lines: readonly QtyLine[], handled: readonly QtyLine[], back: readonly QtyLine[], asked: readonly T[]): T[] {
  const plan = takeWithin(pendingQty(lines, handled), asked, (k, q, l) => new TransferRuleError('OVER_SETTLE', `Dòng ${k}: số lập biên bản (${q}) lớn hơn số còn chờ (${l})`));
  const ve = [...back, ...plan.filter((x) => backToSender(x.cause))];
  if (ve.length && [...pendingQty(lines, ve).values()].every((q) => big(q) === 0n)) throw new TransferRuleError('ALL_BACK', 'Không còn hàng nào đã giao: bên nhận dùng "Từ chối" (bỏ các lần nhận, biên bản trước nếu có)', 'state');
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
