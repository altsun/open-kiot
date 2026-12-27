// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer kernel
// [2026-12-27 10:14 PM Johnny Chu - Chu Hoàng Anh] L2-QR-GD — chuỗi VietQR (EMVCo / NAPAS 247) có số tiền và nội dung, và luật khớp giao dịch ngân hàng với phiếu: đúng mã phiếu đứng riêng + đúng số tiền + là khoản ghi có thành công. Theo open-pos functions/ajax/class-tgs-pos-vietinbank-check.php:326-358, includes/class-tgs-pos-qr-gateway.php:216-230.
import { SCALE, toScaled } from './decimal.js';

const field = (id: string, v: string): string => `${id}${String(v.length).padStart(2, '0')}${v}`;
const crc16 = (s: string): string => { let c = 0xffff; for (let i = 0; i < s.length; i++) { c ^= s.charCodeAt(i) << 8; for (let k = 0; k < 8; k++) c = (c & 0x8000 ? (c << 1) ^ 0x1021 : c << 1) & 0xffff; } return c.toString(16).toUpperCase().padStart(4, '0'); };
/** Mã phiếu trong nội dung chuyển khoản: chỉ chữ và số, vì ngân hàng có thể đổi dấu gạch. */
export const transferToken = (s: string): string => s.normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/gi, 'D').toUpperCase().replace(/[^A-Z0-9]/g, '');
/** "TT QR <mã phiếu> <mã cửa hàng>"; ngân hàng nhận tối đa 25 ký tự ở vài kênh nên mã phiếu đứng trước. */
export const transferContent = (saleNo: string, shop = ''): string => ['TT QR', transferToken(saleNo), transferToken(shop)].filter(Boolean).join(' ').slice(0, 99);

/** Số tiền phải là đồng chẵn: chuyển khoản không nhận phần lẻ. */
export function vietQr(o: { bin: string; account: string; amount: string; content: string }): string {
  if (!/^\d{6}$/.test(o.bin) || !/^[0-9A-Za-z]{1,19}$/.test(o.account)) throw new RangeError('Tài khoản nhận không hợp lệ');
  const scaled = toScaled(o.amount, SCALE.money), unit = toScaled('1', SCALE.money);
  if (scaled <= 0n || scaled % unit !== 0n) throw new RangeError('Số tiền chuyển khoản phải là đồng chẵn, lớn hơn 0');
  const s = field('00', '01') + field('01', '12') + field('38', field('00', 'A000000727') + field('01', field('00', o.bin) + field('01', o.account)) + field('02', 'QRIBFTTA'))
    + field('53', '704') + field('54', (scaled / unit).toString()) + field('58', 'VN') + field('62', field('08', o.content)) + '6304';
  return s + crc16(s);
}

/** Một giao dịch ngân hàng, giữ nguyên chữ ngân hàng trả; `amount` là số đồng dạng chữ. */
export interface BankTxn { id: string; number: string; time: string; amount: string; description: string; status: string; direction: string;
  customer: string; account: string; virtual_account: string; branch: string; terminal: string; method: string }
const OK = new Set(['', '00', 'SUCCESS', 'SUCCESSFUL', 'COMPLETED', 'PAID']), CREDIT = new Set(['', 'CREDIT', 'IN', 'INBOUND', 'CR', 'C']);
export const isCredit = (t: Pick<BankTxn, 'status' | 'direction'>): boolean => OK.has(t.status.trim().toUpperCase()) && CREDIT.has(t.direction.trim().toUpperCase());
/** Mã phải đứng riêng: "HD12" không khớp "HD123" hay "XHD12". Mã có dấu gạch thì nội dung còn gạch, mất gạch hay thành dấu cách đều khớp. */
export function hasToken(description: string, code: string): boolean {
  const parts = code.split(/[^\p{L}\p{N}]+/u).map(transferToken).filter(Boolean);
  return parts.length > 0 && new RegExp(`(^|[^A-Z0-9])${parts.join("[^A-Z0-9]*")}($|[^A-Z0-9])`).test(description.toUpperCase());
}
const dong = (s: string): bigint => (/^\d{1,15}$/.test(s.trim()) ? BigInt(s.trim()) : 0n);
export type BankMatch = { state: 'match'; txn: BankTxn } | { state: 'mismatch'; txn: BankTxn } | { state: 'none' };
/** Có giao dịch đúng mã mà sai tiền thì báo, không nhận; đúng cả hai thì luôn thắng. */
export function matchTransfer(list: readonly BankTxn[], saleNo: string, amount: string): BankMatch {
  const want = toScaled(amount, SCALE.money) / toScaled('1', SCALE.money), mine = list.filter((t) => isCredit(t) && dong(t.amount) > 0n && hasToken(t.description, saleNo));
  const txn = mine.find((t) => dong(t.amount) === want);
  return txn ? { state: 'match', txn } : mine[0] ? { state: 'mismatch', txn: mine[0] } : { state: 'none' };
}
