// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 12:34 AM Johnny Chu - Chu Hoàng Anh] L2-DHQL — MODEL thuần của danh sách đơn: chữ và tiền từng cột, dòng cộng, bảng Excel, nút hoá đơn của đơn. ADAPT open-pos@104b3075:react/src/features/orders/orderRows.ts, einvoice/TaxButtons.tsx:25 (saleTaxView). Cộng bằng số nguyên trên chuỗi của máy chủ.
import { dateTime } from '@bizcity/web-shell/format';
import type { ShellT } from '@bizcity/web-shell/i18n-core';
import { failed, type EinvoiceState, type Issuer } from '../einvoice/api';
import { minus, sign, sum, sumQty, type Fmt } from '../sale/money';
import type { Cell } from '../xlsx';
import { stateOf, type OrderRow } from './api';

/** Còn phải thu: nợ còn lại sau các lần thu, cộng phần chuyển khoản chưa về. Đơn huỷ: 0. */
export const owedOf = (r: OrderRow): string => (stateOf(r) === 'cancelled' ? '0' : sum([r.debt_remaining, r.qr_waiting]));
/** Đã thu = tổng tiền trừ phần còn phải thu, gồm cả tiền thu nợ sau và phần đối trừ hàng trả. Đơn huỷ: 0. */
export const paidOf = (r: OrderRow): string => (stateOf(r) === 'cancelled' ? '0' : minus(r.total, owedOf(r)));
// [2026-12-31 07:12 PM Johnny Chu - Chu Hoàng Anh] MM-5 — số trên phiếu khách cầm khác số đơn thì hiện cả hai, để tìm bằng số trên phiếu là thấy đúng đơn
/** Mã đơn, số trên phiếu khi khác, "+Z" khi đơn có bill Z, kèm trạng thái khi chưa hoàn tất. */
export const codeText = (r: OrderRow, t: ShellT): string => `${r.sale_no}${r.printed_no && r.printed_no !== r.sale_no ? ` ${t('o_printed_no', { no: r.printed_no })}` : ''}${r.z_code ? ' +Z' : ''}${stateOf(r) === 'completed' ? '' : ` (${t(`state.${stateOf(r)}`)})`}`;
/** Tên hình thức; mã riêng của Kế toán mà Kiot chưa có tên thì hiện đúng mã đó. */
export const methodText = (code: string, t: ShellT): string => { const k = `method.${code}`, s = t(k); return s === k || s.endsWith(`:${k}`) ? code : s; };
/** Hình thức thu của đơn, nối bằng dấu cộng (OpenPOS paymentText). */
export const paidBy = (r: OrderRow, t: ShellT): string => [...r.payments.map((p) => methodText(p.method, t)), ...(sign(r.qr_waiting) > 0 ? [t('method.QR')] : []), ...(sign(r.debt) > 0 ? [t('method.CONGNO')] : [])].join(' + ');
export const customerText = (r: OrderRow, t: ShellT): string => r.partner_name || r.partner_phone || t('walk_in');

/** Phiếu kế toán lập không cộng: dòng cộng là tiền của quầy (OpenPOS orderSums). */
export const sumsOf = (all: readonly OrderRow[]) => { const rows = all.filter((r) => !r.ledger); return { orders: rows.length, total: sum(rows.map((r) => r.total)), paid: sum(rows.map(paidOf)), owed: sum(rows.map(owedOf)), items: sumQty(rows.map((r) => r.items)), ledger: all.length - rows.length }; };
/** Chữ đếm ở chân bảng và dòng tổng Excel. */
export const countText = (rows: readonly OrderRow[], t: ShellT, key: 'o_count' | 'ol_sum'): string => { const s = sumsOf(rows), n = t(key, { n: s.orders }); return s.ledger ? t('ol_kt.count', { orders: n, n: s.ledger }) : n; };

export const SHEET_WIDTHS = [6, 22, 22, 13, 22, 13, 13, 11, 8, 17, 16, 16] as const;
/** Đúng các dòng đang lọc, thêm dòng tổng. */
export function orderSheet(rows: readonly OrderRow[], t: ShellT, f: Fmt): Cell[][] {
  const s = sumsOf(rows), n = (v: string): Cell => ({ n: v });
  return [
    ['stt', 'o_code', 'o_customer', 'o_phone', 'o_status', 'o_total', 'o_paid', 'o_unpaid', 'o_items', 'o_created', 'o_staff', 'source'].map((k) => t(k)),
    ...rows.map((r, i) => [n(String(i + 1)), codeText(r, t), customerText(r, t), r.partner_phone, paidBy(r, t), n(r.total), n(paidOf(r)), n(owedOf(r)), n(r.items), dateTime(r.created_at, f), r.created_by_name, r.source_name]),
    ['', countText(rows, t, 'ol_sum'), '', '', '', n(s.total), n(s.paid), n(s.owed), n(s.items), '', '', ''],
  ];
}
/** don-hang-<từ>-<đến>-<ngày giờ>.xlsx; ngày bỏ trống thì bỏ khỏi tên. */
export const sheetName = (from: string, to: string, now: Date): string => {
  const p = (n: number) => String(n).padStart(2, '0');
  return ['don-hang', from, to, `${now.getFullYear()}${p(now.getMonth() + 1)}${p(now.getDate())}`, `${p(now.getHours())}${p(now.getMinutes())}`].filter(Boolean).join('-') + '.xlsx';
};

/** Nút hoá đơn ở chi tiết đơn. hidden: cửa hàng không phát hành ở Kiot (Kế toán phát hành, hoặc chưa bật). cqt: đã có số, chưa gửi cơ quan thuế xong. */
export type SaleTax = 'hidden' | 'done' | 'cqt' | 'running' | 'retry' | 'skipped' | 'send';
export function saleTaxOf(x: { issuer: Issuer; state: EinvoiceState; invoice_no: string; all_z: boolean }): SaleTax {
  if (x.issuer !== 'kiot') return 'hidden';
  if (x.state === 'done') return 'done';
  if (failed(x.state)) return x.invoice_no ? 'cqt' : 'retry';
  if (x.state === 'queued' || x.state === 'issued') return 'running';
  return x.all_z ? 'skipped' : 'send';
}
