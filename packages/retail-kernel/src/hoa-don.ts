// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer kernel
// [2026-12-27 05:07 PM Johnny Chu - Chu Hoàng Anh] P5-HDDT — hoá đơn điện tử, phần luật thuần: số khai từng dòng, người mua, dòng nào gửi thuế.
//   open-pos@104b3075: react/packages/pos-core/src/tax.ts:48-100 (đối chứng 3.000 dòng do chính mã PHP tính), react/packages/pos-core/src/einvoice.ts.
//   Ở đây tính bằng số nguyên: bước "làm tròn trước" của PHP chỉ để bù sai số thực nên không cần, trừ lúc làm tròn LÊN (thuế 0%).
import { DecimalError, SCALE, divRound, fromScaled, toScaled } from './decimal.js';
import { priceLine, type LineInput } from './money.js';

export interface InvoiceLine { unitPrice: string; net: string; tax: string; gross: string }
/**
 * Số khai của một dòng, theo ĐVT bán: đơn giá chưa thuế 2 số lẻ; chưa thuế = tròn đồng(đơn giá × SL); gồm thuế = số khách trả; thuế = phần còn lại.
 * Dựng lại từ đơn giá đã làm tròn nên có thể lệch sổ sách 1 đồng tiền hàng. Thuế 0% / KCT không có chỗ dồn lệch: đơn giá làm tròn LÊN, không khai thấp hơn số đã thu.
 */
export function invoiceLine(l: LineInput): InvoiceLine {
  const paid = BigInt(priceLine(l).gross), qty = toScaled(l.unitQty, SCALE.qty);
  if (qty === 0n) return { unitPrice: '0', net: '0', tax: '0', gross: '0' };
  const rate = l.taxRate.trim().toUpperCase() === 'KCT' ? 0n : toScaled(l.taxRate, SCALE.rate);
  const qs = 10n ** BigInt(SCALE.qty);
  const exact = toScaled(l.unitPriceGross, SCALE.money) * qty - toScaled(l.discountGross ?? '0', SCALE.money) * qs; // xu × 10^4
  const n = exact * 10_000n, d = (10_000n + rate) * qty; // xu của một ĐVT, chưa thuế
  const cents = rate === 0n ? ceilTo(divRound(n * 1_000_000n, d), 1_000_000n) : divRound(n, d);
  const net = divRound(cents * qty, qs * 100n);
  const gross = rate === 0n || net > paid ? net : paid;
  return { unitPrice: fromScaled(cents, 2), net: net.toString(), tax: (gross - net).toString(), gross: gross.toString() };
}
const ceilTo = (v: bigint, by: bigint) => (v + by - 1n) / by;

export const RETAIL_BUYER_LABEL = 'Bán cho người tiêu dùng';
export interface InvoiceBuyer { taxCode?: string; name?: string; company?: string; address?: string; phone?: string; email?: string }
export type BuyerField = 'taxCode' | 'name' | 'address' | 'email';
export interface BuyerProblem { field: BuyerField; message: string }

export const taxDigits = (v: string | null | undefined): string => String(v ?? '').replace(/\D/g, '');
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const validEmail = (v: string | null | undefined): boolean => EMAIL.test(String(v ?? '').trim());
/** Tên trống hoặc nhãn nội bộ: "Khách lẻ", "khach hang le", "Khách vãng lai". */
export function isPlaceholderBuyer(name: string | null | undefined): boolean {
  const s = String(name ?? '').trim().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase().replace(/\s+/g, ' ');
  return ['', 'khach le', 'khach hang le', 'khach vang lai'].includes(s);
}
export const invoiceBuyerName = (name: string | null | undefined): string => (isPlaceholderBuyer(name) ? RETAIL_BUYER_LABEL : String(name).trim());

/** Ô còn thiếu hoặc sai trước khi phát hành, xét từ trên xuống: mã → tên → địa chỉ → email. null = đủ. */
export function buyerProblem(b: InvoiceBuyer): BuyerProblem | null {
  const no = (field: BuyerField, message: string): BuyerProblem => ({ field, message });
  const code = taxDigits(b.taxCode), email = String(b.email ?? '').trim(), name = String(b.name ?? '').trim();
  const badEmail = email && !validEmail(email) ? no('email', 'Email chưa đúng định dạng: sửa lại hoặc xoá trống.') : null;
  if (!code) return badEmail;
  if (![10, 12, 13].includes(code.length)) return no('taxCode', 'Mã số thuế phải có 10 số, 12 số nếu là căn cước công dân, hoặc 13 số nếu là chi nhánh.');
  if (!name) return no('name', 'Đã nhập mã số thuế: phải nhập tên người mua để ghi lên hoá đơn.');
  if (isPlaceholderBuyer(name)) return no('name', `Đã nhập mã số thuế: không được để "${name}", phải nhập tên người mua cụ thể.`);
  if (!String(b.address ?? '').trim()) return no('address', 'Đã nhập mã số thuế: phải nhập địa chỉ để ghi lên hoá đơn.');
  if (code.length === 12 && !email) return no('email', 'Mã căn cước cá nhân: phải nhập email để gửi hoá đơn cho khách.');
  return badEmail;
}
/** Nhà cung cấp từ chối vì thông tin người mua ⇒ mở lại ô người mua để sửa, không phải lỗi kỹ thuật. */
export const isBuyerError = (message: string | null | undefined): boolean => /BUYER|MÃ SỐ THUẾ|MA SO THUE|TAX_CODE/.test(String(message ?? '').toUpperCase());

export interface ReviewLine {
  /** Khách trả cho cả dòng, sau giảm. */
  gross: string; sendTax: boolean;
  /** Quà: gắn với một dòng hàng (parentUnder24 biết khi đã xác định được hàng chính), quà của cả đơn, hay không rõ của hàng nào (unknown: không tự bỏ, nơi gọi cảnh báo). */
  gift?: { scope: 'line' | 'order' | 'unknown'; parentUnder24?: boolean };
  /** Lựa chọn lần trước của thu ngân, chỉ dùng cho dòng bật tắt được. */
  skipped?: boolean;
}
export type LineLock = 'z' | 'under24' | 'under24_order' | 'paid';
export interface LineReview { send: boolean; lock: LineLock | null }
/** Dòng nào gửi thuế, dòng nào không cho đổi. Quà chưa rõ hàng chính thì không tự bỏ: người lập quyết. */
export function reviewLine(l: ReviewLine, orderHasUnder24: boolean): LineReview {
  if (!l.sendTax) return { send: false, lock: 'z' };
  if (l.gift?.scope === 'line' && l.gift.parentUnder24) return { send: false, lock: 'under24' };
  if (l.gift?.scope === 'order' && orderHasUnder24) return { send: false, lock: 'under24_order' };
  const paid = toScaled(l.gross, SCALE.money);
  if (paid < 0n) throw new DecimalError('Thành tiền của dòng phải ≥ 0');
  return paid > 0n ? { send: true, lock: 'paid' } : { send: !l.skipped, lock: null };
}
