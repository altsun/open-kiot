// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 08:42 PM Johnny Chu - Chu Hoàng Anh] L4-TQ — MODEL thuần của màn Tổng quan: hai bảng tiền, 24 giờ và giờ cao điểm, kỳ so sánh, dòng theo kênh, cột bảng sản phẩm. PORT open-pos@104b3075:react/src/features/overview/overview.ts, tiền là chuỗi thập phân.
import { minus, sign, sum, sumQty } from '../sale/money';
import type { Got } from './api';
import type { Col, Words } from './grid';
import { methodName } from './columns';
import type { ReportRange } from './range';

export interface HourBar { hour: number; orders: number; total: string }
interface Source { code: string; name: string; orders: number; total: string; returns: string }
export interface TopRow { sku: string; name: string; qty: string; total: string }
export interface Overview { chi_nhanh: string; from: string; to: string; orders: number; total: string; tax: string; promo: string; credit: string; offset: string; returns: { count: number; total: string; refunded: string };
  by_method: { method: string; amount: string }[]; by_hour: HourBar[]; by_source: Source[]; by_promo: { id: string; code: string; name: string; orders: number; discount: string; gift_qty: string }[]; top: TopRow[] }

export const OVERVIEW_HASH = '#/tong-quan';
export const isOverviewHash = (hash: string): boolean => /^#\/?tong-quan(\?|$)/.test(hash);
export const COMPARES = ['month', 'prev', 'year'] as const;
export type Compare = (typeof COMPARES)[number];
export interface OverviewQuery extends ReportRange { so: Compare }
export const overviewHash = (x: OverviewQuery): string => `${OVERVIEW_HASH}?${new URLSearchParams({ tu: x.from, den: x.to, ...(x.so !== 'month' ? { so: x.so } : {}) })}`;
export function overviewOf(hash: string, today: string): OverviewQuery {
  const p = new URLSearchParams(hash.split('?')[1] ?? '');
  return { from: p.get('tu') ?? today, to: p.get('den') ?? today, so: COMPARES.find((x) => x === p.get('so')) ?? 'month' };
}

export interface MoneyRow { key: string; label: string; value: string; tone?: 'minus' | 'total' | 'muted' }
/** Tổng tiền bán − hàng trả lại = tổng doanh thu. */
export const salesRows = (d: Overview, { t }: Words): MoneyRow[] => [
  { key: 'total', label: t('tq_total'), value: d.total }, { key: 'returns', label: t('tq_returns', { n: d.returns.count }), value: d.returns.total, tone: 'minus' }, { key: 'net', label: t('tq_net'), value: minus(d.total, d.returns.total), tone: 'total' },
];
/** Từng hình thức đã thu; phần ghi nợ và phần đối trừ đổi hàng hiện riêng, không phải tiền thu; trừ tiền đã trả khách. */
export function paymentRows(d: Overview, w: Words): MoneyRow[] {
  const { t } = w, aside = (key: string, label: string, value: string): MoneyRow[] => (sign(value) > 0 ? [{ key, label: t(label), value, tone: 'muted' }] : []);
  return [...d.by_method.map((m) => ({ key: m.method, label: t('tq_paid', { method: methodName(m.method, w) }), value: m.amount })), ...aside('debt', 'tq_credit', d.credit), ...aside('offset', 'tq_offset', d.offset),
    { key: 'refund', label: t('tq_refund'), value: d.returns.refunded, tone: 'minus' }, { key: 'received', label: t('tq_received'), value: minus(sum(d.by_method.map((m) => m.amount)), d.returns.refunded), tone: 'total' }];
}
export const hours24 = (by: readonly HourBar[]): HourBar[] => Array.from({ length: 24 }, (_, hour) => by.find((x) => x.hour === hour) ?? { hour, orders: 0, total: '0' });
/** Giờ nhiều đơn nhất, bằng nhau thì nhiều tiền hơn; không có đơn thì null. */
export function peakHour(bars: readonly HourBar[]): HourBar | null {
  let best: HourBar | null = null;
  for (const b of bars) if (b.orders > 0 && (!best || b.orders > best.orders || (b.orders === best.orders && sign(minus(b.total, best.total)) > 0))) best = b;
  return best;
}
const two = (n: number) => String(n).padStart(2, '0');
export const hourLabel = (h: number): string => `${two(h)}:00–${two(h + 1)}:00`;

const DAY = 86_400_000, iso = (ms: number) => new Date(ms).toISOString().slice(0, 10), daysIn = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();
/** Lùi theo tháng: ngày cuối tháng ứng với ngày cuối tháng đích; ngày không có ở tháng đích thì lấy ngày cuối. */
function back(date: string, months: number): string {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number], at = y * 12 + m - 1 - months, ty = Math.floor(at / 12), tm = (at % 12) + 1, len = daysIn(ty, tm);
  return `${ty}-${two(tm)}-${two(d === daysIn(y, m) ? len : Math.min(d, len))}`;
}
export function compareRange({ from, to, so }: OverviewQuery): ReportRange {
  if (so !== 'prev') { const n = so === 'year' ? 12 : 1; return { from: back(from, n), to: back(to, n) }; }
  const end = Date.parse(from) - DAY;
  return { from: iso(end - (Date.parse(to) - Date.parse(from))), to: iso(end) };
}
const one = (part: number, of: number): number | null => (of ? Math.round((part / of) * 1000) / 10 : null);
export interface ChannelRow { code: string; name: string; orders: number; returns: string; net: string; /** Doanh thu trên một đơn. */ avg: string | null; /** Phần trăm trong tổng thuần. */ share: number | null; prevNet: string; /** Phần trăm đổi so kỳ so; kỳ so bằng 0 thì null. */ change: number | null }
/** Thuần của kênh = doanh thu − hàng trả theo kênh của đơn gốc; kênh chỉ có ở kỳ so vẫn hiện. Nhiều nhất trước. */
export function channelRows(cur: Overview, prev: Overview | null): ChannelRow[] {
  const net = (x: Source | undefined) => (x ? minus(x.total, x.returns) : '0'), all = cur.by_source.reduce((s, x) => s + Number(net(x)), 0), was = new Map((prev?.by_source ?? []).map((x) => [x.code, x]));
  return [...new Set([...cur.by_source.map((x) => x.code), ...was.keys()])].map((code): ChannelRow => {
    const c = cur.by_source.find((x) => x.code === code), p = was.get(code), a = Number(net(c)), b = Number(net(p));
    return { code, name: c?.name ?? p?.name ?? code, orders: c?.orders ?? 0, returns: c?.returns ?? '0', net: net(c), avg: c?.orders ? String(Math.round(Number(c.total) / c.orders)) : null, share: one(a, all), prevNet: net(p), change: one(a - b, Math.abs(b)) };
  }).sort((x, y) => Number(y.net) - Number(x.net) || x.name.localeCompare(y.name, 'vi'));
}
export const TOP_COLS: readonly Col<TopRow>[] = [{ k: 'name', get: (r) => r.name }, { k: 'sku', get: (r) => r.sku }, { k: 'quantity', get: (r) => r.qty, kind: 'qty', sum: 'qty' }, { k: 'revenue', get: (r) => r.total, kind: 'money', sum: 'total' }];
export const topGrid = (d: Overview): Got<TopRow> => ({ branch: d.chi_nhanh, items: d.top, total: d.top.length, page: 1, size: 0, sums: { qty: sumQty(d.top.map((x) => x.qty)), total: sum(d.top.map((x) => x.total)) } });
