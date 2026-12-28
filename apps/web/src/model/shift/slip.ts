// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 12:58 PM Johnny Chu - Chu Hoàng Anh] L1-CA — MODEL thuần: phiếu chốt ca 80 mm, in bằng cùng khung với bill. ADAPT open-pos@104b3075:react/src/features/shift/shiftReceipt.ts. Phiếu luôn là tiếng Việt.
import { dateTime } from '@bizcity/web-shell/format';
import { METHOD_VI, type BillModel } from '../print/bill';
import type { BillShop } from '../print/shop'; // P5-TC
import { showMoney, sign } from '../sale/money';
import type { ShiftReport } from './api';

const VI = { locale: 'vi' };
const vnd = (v: string) => showMoney(v, VI);
export interface SlipContext { store: string; shop?: BillShop; counter: string; cashier?: string; warnings: string[] }

export function buildSlip(r: ShiftReport, ctx: SlipContext): BillModel {
  const count = r.cash_count ?? [];
  return {
    store: ctx.store, shop: ctx.shop,
    title: 'PHIẾU CHỐT CA',
    meta: [
      { label: 'Quầy', value: ctx.counter }, ...(ctx.cashier ? [{ label: 'Thu ngân', value: ctx.cashier }] : []),
      { label: 'Mở ca', value: dateTime(r.opened_at, VI) }, { label: 'Chốt ca', value: dateTime(r.closed_at, VI) },
    ],
    items: [],
    summary: [
      { label: 'Số đơn', value: String(r.order_count) }, { label: 'Doanh thu', value: vnd(r.total), strong: true },
      ...r.by_payment.map((m) => ({ label: METHOD_VI[m.method] ?? m.method, value: vnd(m.amount) })),
      ...(sign(r.ship_collected ?? '0') > 0 ? [{ label: 'Trong đó tiền ship thu hộ', value: vnd(r.ship_collected!) }] : []), // L2-SHIP
      { label: `Hoàn hàng (${r.return_count} phiếu, tiền mặt)`, value: `-${vnd(r.cash_refunds)}` },
      ...(sign(r.debt_sales) > 0 ? [{ label: `Ghi nợ (${r.debt_order_count} đơn)`, value: vnd(r.debt_sales) }] : []),
    ],
    payment: [
      { label: 'Tiền đầu ca', value: vnd(r.opening_cash) }, { label: 'Tiền mặt bán', value: vnd(r.cash_sales) }, ...(sign(r.cash_debt_collected) > 0 ? [{ label: 'Thu nợ tiền mặt', value: vnd(r.cash_debt_collected) }] : []),
      ...(sign(r.cash_transfer_out ?? '0') > 0 ? [{ label: `Chuyển tiền (${r.cash_transfers?.length ?? 0} phiếu)`, value: `-${vnd(r.cash_transfer_out!)}` }] : []), // L3-CA-CHUYEN-TIEN
      { label: 'Két phải có', value: vnd(r.expected_cash), strong: true }, { label: 'Đếm được', value: vnd(r.counted_cash), strong: true }, { label: 'Chênh lệch', value: vnd(r.difference) },
    ],
    extra: [
      ...(r.forced ? [{ label: 'Chốt khi còn việc dở', value: r.note }] : r.note ? [{ label: 'Ghi chú', value: r.note }] : []),
      ...count.map((l) => ({ label: `${vnd(String(l.denom))} × ${l.qty}`, value: vnd(String(l.denom * l.qty)) })),
      ...(r.cash_other !== null && sign(r.cash_other) > 0 ? [{ label: 'Tiền lẻ khác', value: vnd(r.cash_other) }] : []),
      ...ctx.warnings.map((w) => ({ label: 'Chuyển ca sau', value: w })),
    ],
    footer: [],
    sign: ['Thu ngân ký', 'Quản lý ký'],
  };
}
