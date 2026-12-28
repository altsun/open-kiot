// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 11:49 PM Johnny Chu - Chu Hoàng Anh] L2-ONLINE-MAN — luật của phiếu lập, sửa đơn online: chỉ gửi trường đã đổi; giá cửa hàng tạm tính. Theo open-pos react/src/features/online/OnlineOrdersPage.tsx (EditDialog, CreateDialog, useOnlineEstimate).
import { divRound, fromScaled, onlineSaleSource, SCALE, toScaled } from '@open-kiot/retail-kernel';
import type { FoundItem } from '../sale/cart';
import type { Quote, QuoteAsk } from '../sale/api';
import { minus, sign, sum } from '../sale/money';
import type { LineBody, OnlineOrder, OrderBody } from './api';

/** Hàng chỉ thêm từ danh mục; dòng có sẵn giữ nguyên tên, đơn vị và giá đã báo khách. */
export interface FormLine { key: number; item: LineBody; qty: string }
export interface OnlineForm { name: string; phone: string; address: string; note: string; ship: string; lines: FormLine[] }
export const emptyForm = (): OnlineForm => ({ name: '', phone: '', address: '', note: '', ship: '0', lines: [] });
const whole = (v: string): string => v.replace(/\.0+$/, '');
export const formOf = (o: OnlineOrder): OnlineForm => ({ name: o.customer_name, phone: o.phone, address: o.address, note: o.note, ship: whole(o.ship_fee), lines: o.lines.map(({ item_id: _i, ...l }, key) => ({ key, item: l, qty: l.qty })) });
export const lineOf = (x: FoundItem): LineBody => ({ sku: x.sku, name: x.name, unit: x.units[0]?.unit ?? '', qty: '1', price: x.units[0]?.price_gross ?? '0' });
/** Quét, chọn lại mã đã có thì cộng một. */
export function addLine(f: OnlineForm, item: LineBody): OnlineForm {
  const at = f.lines.findIndex((l) => l.item.sku === item.sku && l.item.unit === item.unit);
  return { ...f, lines: at < 0 ? [...f.lines, { key: Math.max(-1, ...f.lines.map((l) => l.key)) + 1, item, qty: '1' }] : f.lines.map((l, i) => (i === at && /^\d+$/.test(l.qty) ? { ...l, qty: String(Number(l.qty) + 1) } : l)) };
}

export const cleanPhone = (s: string): string => s.replace(/[\s.-]/g, '');
const digits = (s: string): string => s.replace(/\D/g, '').replace(/^0+(?=\d)/, '') || '0';
export type FormProblem = 'ol_bad_phone' | 'ol_no_line' | 'ol_bad_qty';
/** Chỗ sai đầu tiên của phiếu. */
export function formProblem(f: OnlineForm): FormProblem | null {
  if (!/^0\d{9,10}$/.test(cleanPhone(f.phone))) return 'ol_bad_phone';
  if (!f.lines.length) return 'ol_no_line';
  return f.lines.every((l) => /^\d{1,9}(\.\d{1,3})?$/.test(l.qty) && /[1-9]/.test(l.qty)) ? null : 'ol_bad_qty';
}
export const bodyOf = (f: OnlineForm): OrderBody => ({ customer_name: f.name.trim(), phone: cleanPhone(f.phone), address: f.address.trim(), note: f.note.trim(), ship_fee: digits(f.ship), lines: f.lines.map((l) => ({ ...l.item, qty: l.qty })) });
/** Chỉ trường khác với đơn đang có; rỗng = chưa sửa gì. */
export function patchOf(o: OnlineOrder, f: OnlineForm): Partial<OrderBody> {
  const b = bodyOf(f), old = bodyOf(formOf(o)), out: Partial<OrderBody> = {};
  for (const k of ['customer_name', 'phone', 'address', 'note', 'ship_fee'] as const) if (b[k] !== old[k]) out[k] = b[k];
  const same = (x: OrderBody) => JSON.stringify(x.lines.map((l) => [l.sku, l.qty]));
  if (same(b) !== same(old)) out.lines = b.lines;
  return out;
}

/** Tiền hàng theo giá bot đã báo khách, chỉ để đối chiếu. */
export const botTotal = (o: Pick<OnlineOrder, 'lines'>): string => sum(o.lines.map((l) => fromScaled(divRound(toScaled(l.qty, SCALE.qty) * toScaled(l.price, SCALE.money), 10n ** BigInt(SCALE.qty)), SCALE.money)));
export const missingSkus = (o: Pick<OnlineOrder, 'lines'>): string[] => o.lines.filter((l) => !l.item_id).map((l) => l.sku);
/** Câu hỏi giá gửi máy chủ: kênh bán, khách như lúc lập hoá đơn. Không còn mặt hàng nào bán được thì không hỏi. */
export function askOf(o: OnlineOrder, quay: string, sources: readonly { code: string; name: string; kind: string }[]): (QuoteAsk & { source?: string }) | null {
  const lines = o.lines.flatMap((l, i) => (l.item_id ? [{ line_key: `ol${i}`, item_id: l.item_id, qty: l.qty, ...(l.unit ? { unit: l.unit } : {}) }] : []));
  if (!lines.length) return null;
  const source = onlineSaleSource(o.source, sources);
  return { quay, lines, promo: { selected: [], coupons: [], gift_qty: {} }, partner_phone: o.phone, ...(source ? { source } : {}) } as QuoteAsk & { source?: string };
}
export interface Estimate { lines: { key: string; name: string; qty: string; unit: string; amount: string; gift: boolean }[]; gross: string; discount: string; total: string; ship: string; sum: string; /** Bot báo khách khác giá cửa hàng. */ differs: boolean }
export function estimateOf(o: OnlineOrder, q: Quote): Estimate {
  const amount = (l: Quote['lines'][number]) => sum([l.gross, l.discount_gross]), sold = q.lines.filter((l) => !l.is_gift);
  const gross = sum(sold.map(amount)), total = q.totals.total, ship = o.ship_fee;
  return { lines: q.lines.map((l) => ({ key: l.line_key, name: l.name, qty: l.qty, unit: l.unit, amount: l.is_gift ? '0' : amount(l), gift: l.is_gift })), gross, discount: minus(gross, total), total, ship, sum: sum([total, ship]), differs: sign(minus(botTotal(o), total)) !== 0 };
}
