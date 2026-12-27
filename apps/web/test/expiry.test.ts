// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 06:03 PM Johnny Chu - Chu Hoàng Anh] L4-MAN-HAN — test model Hàng sắp hết hạn: mức gấp đúng ngưỡng, gộp lô, lọc theo chữ hiện trên màn, dòng Excel.
import { describe, expect, it } from 'vitest';
import type { ShellT } from '@bizcity/web-shell/i18n-core';
import { byDate, daysText, expirySheet, inGroups, strategicGroups, urgency, viewExpiry, type Entry, type Expiring } from '../src/model/stock/expiry';

const f = { locale: 'vi' as const, timeZone: 'Asia/Ho_Chi_Minh' }, t = ((k: string, v?: Record<string, unknown>) => (v ? `${k}:${Object.values(v).join(',')}` : k)) as ShellT;
const lo = (lot_no: string, exp_date: string | null, quantity: string, days_remaining: number | null): Entry => ({ lot_no, exp_date, quantity, days_remaining });
const hang = (sku: string, name: string, entries: Entry[], max: string | null = null): Expiring => ({ item_id: sku, sku, name, unit: 'Hộp', sale_price: '32000', total_qty: '1500.5', actual_stock: '1500.5', max_qty: max, earliest_exp_date: entries[0]!.exp_date, min_days_remaining: entries[0]!.days_remaining, strategic_group: null, entries });

describe('L4-MAN-HAN', () => {
  it('ngưỡng như OpenPOS: quá hạn tới 7 ngày là gấp, 8 tới 15 ngày là sắp tới, xa hơn hoặc không hạn thì thường', () => {
    expect([-1, 0, 7, 8, 15, 16, null].map(urgency)).toEqual(['hot', 'hot', 'hot', 'warm', 'warm', undefined, undefined]);
    expect([-3, 0, 5, null].map((d) => daysText(d, t))).toEqual(['hh_over:3', 'hh_today', 'hh_left:5', 'hh_no_date']);
  });
  it('gộp cùng số lô và cùng hạn; cùng hạn khác số lô thì tách; hạn gần trước, không hạn cuối', () => {
    const r = byDate([lo('', null, '2', null), lo('B', '2027-01-09', '1.5', 9), lo('A', '2027-01-09', '1', 9), lo('B', '2027-01-09', '0.125', 9), lo('C', '2026-12-30', '4', -1), lo('B', '2027-02-01', '3', 32)]);
    expect(r.map((x) => [x.lot_no, x.quantity])).toEqual([['C', '4'], ['A', '1'], ['B', '1.625'], ['B', '3'], ['', '2']]);
  });
  it('lọc theo chữ hiện trên màn, không dấu: tiền và số có dấu chấm, ngày kiểu Việt, câu còn lại', () => {
    const rows = [hang('X1', 'Sữa đặc', [lo('A', '2027-01-09', '1', 9)], '40'), hang('X2', 'Kẹo', [lo('', null, '1', null)])];
    const loc = (q: Record<string, string>) => viewExpiry(rows, q, t, f).map((x) => x.sku);
    expect([loc({ name: 'sua dac' }), loc({ price: '32.000' }), loc({ qty: '1.500,5' }), loc({ max: '40' }), loc({ exp: '09/01/2027' }), loc({ exp: 'left:9' }), loc({ exp: 'no_date' }), loc({ name: 'k', max: '4' })])
      .toEqual([['X1'], ['X1', 'X2'], ['X1', 'X2'], ['X1'], ['X1'], ['X1'], ['X2'], []]);
  });
  it('Excel: mỗi lô một dòng, số thứ tự chạy liền, không hạn thì để trống', () => {
    const r = expirySheet([hang('X1', 'Sữa', [lo('A', '2027-01-09', '1', 9), lo('', null, '2', null)]), hang('X2', 'Kẹo', [lo('K', '2027-02-01', '3', 32)], '40')], t).slice(1);
    expect(r).toEqual([[{ n: '1' }, 'X1', 'Sữa', 'Hộp', { n: '32000' }, 'A', '09/01/2027', { n: '9' }, { n: '1' }, ''], [{ n: '2' }, 'X1', 'Sữa', 'Hộp', { n: '32000' }, '', '', '', { n: '2' }, ''], [{ n: '3' }, 'X2', 'Kẹo', 'Hộp', { n: '32000' }, 'K', '01/02/2027', { n: '32' }, { n: '3' }, { n: '40' }]]);
  });
  it('nhóm chiến lược: đếm theo nhóm, giữ thứ tự máy chủ; chọn nhiều nhóm là một trong các nhóm; nhóm đã chọn không còn thì lấy hết', () => {
    const cl = (sku: string, code: string | null): Expiring => ({ ...hang(sku, sku, [lo('', null, '1', null)]), strategic_group: code ? { code, label: `${code} - tên` } : null });
    const rows = [cl('1', 'Z'), cl('2', 'A'), cl('3', 'Z'), cl('4', null)], ma = (p: string[]) => inGroups(rows, p).map((r) => r.sku).join('');
    expect(strategicGroups(rows)).toEqual([{ code: 'Z', label: 'Z - tên', n: 2 }, { code: 'A', label: 'A - tên', n: 1 }]);
    expect([ma([]), ma(['Z']), ma(['A', 'Z']), ma(['A', 'MAT']), ma(['MAT'])]).toEqual(['1234', '13', '123', '2', '1234']);
  });
});
