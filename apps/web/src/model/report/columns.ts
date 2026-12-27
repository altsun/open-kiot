// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 08:13 PM Johnny Chu - Chu Hoàng Anh] L4-BCB-2 — MODEL: cột của năm báo cáo bán hàng, đúng thứ tự của OpenPOS. PORT open-pos@104b3075:react/src/features/reports/columns.ts. Không có cột giá vốn.
import { dateTime } from '@bizcity/web-shell/format';
import { showQty } from '../sale/money';
import type { CareRow, CollectRow, DayRow, DocRow, GroupRow, LineRow } from './api';
import type { Col, Words } from './grid';
import type { Kind } from './route';

export const vnDay = (d: string | null): string => (d ?? '').split('-').reverse().join('/');
/** Mã hình thức ⇒ tên; mã lạ của cửa hàng thì hiện chính mã. */
export function methodName(code: string, { t }: Pick<Words, 't'>): string {
  const k = code === 'offset' ? 'method.DOI_TRU' : code === 'debt' ? 'method.CONGNO' : `method.${code}`, s = t(k);
  return s === k ? code : s;
}
const methods = (r: { methods: readonly string[] }, w: Words) => r.methods.map((m) => methodName(m, w)).join(', ');
const staffId = (r: { created_by: string }) => r.created_by.replace(/^user:/, '');
const yes = (on: boolean, { t }: Words) => (on ? t('rp_yes') : '');
/** Dòng xuất nhiều lô thì kèm số lượng từng lô. */
export const lotText = (r: Pick<LineRow, 'lots'>, w: Words): string => (r.lots.length < 2 ? (r.lots[0]?.lot_no ?? '') : r.lots.map((l) => `${l.lot_no} (${showQty(l.qty, w.f)})`).join(', '));
export const expText = (r: Pick<LineRow, 'lots'>): string => [...new Set(r.lots.map((l) => vnDay(l.exp_date)).filter(Boolean))].join(', ');

/** Cột Trả lại chỉ có nghĩa khi xem lẫn phiếu bán và phiếu trả. */
export const lineCols = (kind: Kind): Col<LineRow>[] => [
  { k: 'sku', get: (r) => r.sku }, { k: 'name', get: (r) => r.name }, { k: 'group', get: (r) => r.group }, { k: 'date', get: (r, w) => dateTime(r.created_at, w.f) }, { k: 'doc', get: (r) => r.doc },
  ...(kind === 'all' ? [{ k: 'returned', get: (r: LineRow, w: Words) => yes(r.is_return, w) }] : []),
  { k: 'qty', get: (r) => r.qty, kind: 'qty' }, { k: 'unit', get: (r) => r.unit }, { k: 'price', get: (r) => r.price, kind: 'money' }, { k: 'discount', get: (r) => r.discount, kind: 'money' },
  { k: 'gross', get: (r) => r.gross, kind: 'money', sum: 'gross' }, { k: 'revenue', get: (r) => r.revenue, kind: 'money', sum: 'revenue' },
  { k: 'cashier', get: (r) => r.created_by_name }, { k: 'cashier_id', get: staffId }, { k: 'customer', get: (r) => r.partner_name }, { k: 'phone', get: (r) => r.partner_phone }, { k: 'payment', get: methods },
  { k: 'lot', get: lotText }, { k: 'exp', get: expText }, { k: 'channel', get: (r) => r.source_name }, { k: 'note', get: (r) => r.note },
];
export const DOC_COLS: readonly Col<DocRow>[] = [
  { k: 'sale_doc', get: (r) => r.doc }, { k: 'date', get: (r, w) => dateTime(r.created_at, w.f) }, { k: 'reason', get: (r) => (r.is_return ? 'NTH1' : 'XBA') }, { k: 'returned', get: (r, w) => yes(r.is_return, w) },
  { k: 'origin', get: (r) => (r.is_return ? r.sale_branch : '') }, { k: 'manual_gift', get: (r, w) => yes(r.manual_gift, w) }, { k: 'customer', get: (r) => r.partner_name }, { k: 'phone', get: (r) => r.partner_phone },
  { k: 'cashier', get: (r) => r.created_by_name }, { k: 'cashier_id', get: staffId }, { k: 'payment', get: methods },
  { k: 'total', get: (r) => r.total.replace(/^-/, ''), kind: 'money' }, { k: 'revenue', get: (r) => r.total, kind: 'money', sum: 'total' }, { k: 'paid', get: (r) => r.paid, kind: 'money', sum: 'paid' }, { k: 'debt', get: (r) => r.debt, kind: 'money', sum: 'debt' },
  { k: 'channel', get: (r) => r.source_name }, { k: 'note', get: (r) => r.note },
];
export const collectCols = (branch: string): Col<CollectRow>[] => [
  { k: 'receipt_no', get: (r) => r.receipt_no }, { k: 'receipt_date', get: (r, w) => dateTime(r.received_at, w.f) }, { k: 'sale_no', get: (r) => r.sale_no }, { k: 'sale_date', get: (r, w) => (r.sale_at ? dateTime(r.sale_at, w.f) : '') },
  // Tổng tiền là tiền của lần thu này, không phải tổng đơn: đơn thu nhiều lần không bị cộng lặp (sales-report.ts:382)
  { k: 'collect_total', get: (r) => r.amount, kind: 'money', sum: 'amount' }, { k: 'amount', get: (r) => r.amount, kind: 'money', sum: 'amount' }, { k: 'customer_code', get: (r) => r.partner_code }, { k: 'customer_name', get: (r) => r.partner_name }, { k: 'branch', get: () => branch },
  { k: 'bank', get: (r) => r.bank }, { k: 'method', get: (r, w) => methodName(r.method, w) }, { k: 'sale_branch', get: (r) => r.sale_branch }, { k: 'collect_reason', get: (r) => (r.method === 'TM' ? 'TBHTM' : 'TTBHK') }, { k: 'collect_note', get: (r, w) => r.note || (r.kind === 'sale' ? w.t('rp_paid_now') : '') },
  { k: 'type', get: (r, w) => w.t(`rp_type_${r.kind}`) }, { k: 'collector', get: (r) => r.created_by_name },
];
export const CARE_COLS: readonly Col<CareRow>[] = [
  { k: 'sale_doc', get: (r) => r.doc }, { k: 'date', get: (r, w) => dateTime(r.created_at, w.f) }, { k: 'sku', get: (r) => r.sku }, { k: 'name', get: (r) => r.name }, { k: 'quantity', get: (r) => r.qty, kind: 'qty', sum: 'qty' }, { k: 'base_unit', get: (r) => r.base_unit },
  { k: 'customer_name', get: (r) => r.partner_name }, { k: 'phone', get: (r) => r.partner_phone }, { k: 'address', get: (r) => r.address }, { k: 'birthday', get: (r) => vnDay(r.birthday) }, { k: 'note', get: (r) => r.note },
];
export type Display = 'all' | 'qty' | 'revenue';
export const DISPLAYS: readonly Display[] = ['all', 'qty', 'revenue'];
const GROUP_COLS: readonly Col<GroupRow>[] = [
  { k: 'sku', get: (r) => r.sku }, { k: 'name', get: (r) => r.name }, { k: 'group', get: (r) => r.group }, { k: 'quantity', get: (r) => r.qty, kind: 'qty', sum: 'qty' }, { k: 'revenue', get: (r) => r.revenue, kind: 'money', sum: 'revenue' },
];
/** Kiểu hiển thị chỉ ẩn cột, không hỏi lại máy chủ. */
export const groupCols = (d: Display): Col<GroupRow>[] => GROUP_COLS.filter((c) => d === 'all' || !['quantity', 'revenue'].includes(c.k) || c.k === (d === 'qty' ? 'quantity' : 'revenue'));
export const DAY_COLS: readonly Col<DayRow>[] = [
  { k: 'date', get: (r) => vnDay(r.date) }, { k: 'quantity', get: (r) => r.qty, kind: 'qty', sum: 'qty' }, { k: 'revenue', get: (r) => r.revenue, kind: 'money', sum: 'revenue' }, { k: 'share', get: (r) => r.share, kind: 'percent' },
];
