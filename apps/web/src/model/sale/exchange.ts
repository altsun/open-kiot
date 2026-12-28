// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 02:08 PM Johnny Chu - Chu Hoàng Anh] L1-DOI — MODEL thuần: hoá đơn đổi hàng. Mang theo phần hàng trả; tiền hàng trả trừ khi thanh toán, khách chỉ trả phần chênh (retail.sale-return R07). Phiếu hoàn và đơn mới ghi cùng một lần ở máy chủ.
//   Theo open-pos@104b3075:react/src/features/cart/cartLogic.ts:190 (startExchange, cancelExchange).
import { activeTab, addTab, isLocked, tabById, MAX_TABS, type CartState, type Env } from './cart';
import type { CartCustomer } from './customer';
import type { Condition } from '../return-approval/api';
import { minus, sign, sum } from './money';

/** Phần hàng trả gửi máy chủ. */
export interface ReturnPart { sale_no: string; lines: { line_key: string; qty: string; condition?: Condition }[]; reason: string; note?: string; /** Yêu cầu trả quá hạn / khác cửa hàng đã duyệt; phiếu phải đúng nội dung đã duyệt. */ approval_id?: string }
/** `credit` = tiền hàng trả xem trước; máy chủ tính lại và từ chối nếu lệch. */
export interface Exchange { part: ReturnPart; credit: string; /** Khách của đơn gốc: đơn đổi luôn mang khách này. */ customer?: CartCustomer;
  // [2026-12-28 06:10 PM Johnny Chu - Chu Hoàng Anh] L3-DOI-DUYET — hàng khách trả kèm tình trạng, chỉ để hiện ở khung thanh toán; hoá đơn đổi mở trước bản này không có
  goods?: { name: string; unit: string; qty: string; condition: Condition }[] }
export interface ExchangeStart { quay: string; exchange: Exchange }

/** Mở hoá đơn mới cho lần đổi hàng; đủ số hoá đơn tối đa thì giữ nguyên giỏ. */
export function startExchange(s: CartState, exchange: Exchange, env: Env): CartState {
  if (s.tabs.length >= MAX_TABS) return s;
  const next = addTab(s, env), id = activeTab(next).id;
  return { ...next, tabs: next.tabs.map((t) => (t.id === id ? { ...t, exchange, ...(exchange.customer ? { customer: exchange.customer } : {}) } : t)) };
}
/** Bỏ phần hoàn: thành hoá đơn bán thường. */
export function dropExchange(s: CartState, tabId: string): CartState {
  const t = tabById(s, tabId);
  return !t || isLocked(t) ? s : { ...s, tabs: s.tabs.map((x) => { if (x.id !== tabId) return x; const { exchange: _gone, ...rest } = x; return rest; }) };
}

/** Khách còn phải trả sau khi trừ tiền hàng trả. */
export const dueOf = (total: string, x: Exchange | undefined): string => (x ? minus(total, x.credit) : total);
export const tooLow = (total: string, x: Exchange | undefined): boolean => sign(dueOf(total, x)) < 0;
export const fullTotal = (due: string, x: Exchange | undefined): string => (x ? sum([due, x.credit]) : due);

/** Màn Hoàn hàng giao cho màn bán; chỉ sống trong thẻ trình duyệt này. */
const SLOT = 'open-kiot-doi-hang';
export const handOver = (x: ExchangeStart): void => sessionStorage.setItem(SLOT, JSON.stringify(x));
export function takeOver(quay: string): Exchange | null {
  const raw = sessionStorage.getItem(SLOT);
  if (!raw) return null;
  const x = JSON.parse(raw) as ExchangeStart;
  if (x.quay !== quay) return null;
  sessionStorage.removeItem(SLOT);
  return x.exchange;
}
