// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 08:44 PM Johnny Chu - Chu Hoàng Anh] L4-TQ — MODEL thuần của màn Tổng quan: bảng tiền, giờ cao điểm, kỳ so sánh, dòng theo kênh, địa chỉ.
import { describe, expect, it } from 'vitest';
import { saleT } from '../src/i18n/sale';
import { channelRows, compareRange, hourLabel, hours24, isOverviewHash, overviewHash, overviewOf, paymentRows, peakHour, salesRows, topGrid, type Compare, type Overview } from '../src/model/report/overview';

const w = { t: saleT('vi'), f: { locale: 'vi-VN' } };
const d = (o: Partial<Overview> = {}): Overview => ({ chi_nhanh: 'CN1', from: '2026-12-27', to: '2026-12-27', orders: 0, total: '0', tax: '0', promo: '0', credit: '0', offset: '0', returns: { count: 0, total: '0', refunded: '0' }, by_method: [], by_hour: [], by_source: [], by_promo: [], top: [], ...o });
const hang = (r: { label: string; value: string; tone?: string }[]) => r.map((x) => [x.label, x.value, x.tone ?? '']);

describe('L4-TQ thống kê bán hàng', () => {
  it('kết quả bán hàng: tiền bán trừ hàng trả là tổng doanh thu', () => {
    expect(hang(salesRows(d({ total: '900000', returns: { count: 2, total: '150000', refunded: '0' } }), w))).toEqual([['Tổng tiền bán hàng', '900000', ''], ['Trừ hàng trả lại (2 phiếu)', '150000', 'minus'], ['Tổng doanh thu', '750000', 'total']]);
  });
  it('tiền thanh toán: ghi nợ và đối trừ hiện riêng, không cộng vào tiền thực nhận; chỉ trừ tiền thật đã trả khách', () => {
    const r = d({ credit: '200000', offset: '100000', by_method: [{ method: 'TM', amount: '500000' }, { method: 'CK', amount: '70000.5' }], returns: { count: 2, total: '180000', refunded: '80000' } });
    expect(hang(paymentRows(r, w))).toEqual([['Tiền mặt đã thu', '500000', ''], ['Chuyển khoản đã thu', '70000.5', ''], ['Ghi nợ (chưa thu)', '200000', 'muted'], ['Đối trừ đổi hàng (không thu tiền)', '100000', 'muted'], ['Trừ tiền đã trả khách', '80000', 'minus'], ['Tiền thực nhận', '490000.5', 'total']]);
    expect(paymentRows(d(), w).map((x) => x.key)).toEqual(['refund', 'received']);
  });
  it('đủ 24 giờ; giờ cao điểm là giờ nhiều đơn nhất, bằng nhau thì nhiều tiền hơn; không có đơn thì không có giờ cao điểm', () => {
    const h = (...x: [number, number, string][]) => hours24(x.map(([hour, orders, total]) => ({ hour, orders, total })));
    expect([h([9, 1, '5']).length, h([9, 1, '5'])[9], h([9, 1, '5'])[8]]).toEqual([24, { hour: 9, orders: 1, total: '5' }, { hour: 8, orders: 0, total: '0' }]);
    expect([peakHour(h([8, 3, '10'], [9, 2, '99'])), peakHour(h([8, 2, '10'], [9, 2, '99'], [10, 2, '99'])), peakHour(h())]).toEqual([{ hour: 8, orders: 3, total: '10' }, { hour: 9, orders: 2, total: '99' }, null]);
    expect([hourLabel(9), hourLabel(23)]).toEqual(['09:00–10:00', '23:00–24:00']);
  });
  it('kỳ so sánh: tháng trước, năm trước giữ ngày cuối tháng; kỳ liền trước cùng số ngày', () => {
    const c = (from: string, to: string, so: Compare) => Object.values(compareRange({ from, to, so })).join(' ');
    expect(c('2026-12-01', '2026-12-27', 'month')).toBe('2026-11-01 2026-11-27');
    expect(c('2027-01-15', '2027-03-31', 'month')).toBe('2026-12-15 2027-02-28');
    expect(c('2027-02-28', '2027-03-30', 'month')).toBe('2027-01-31 2027-02-28');
    expect(c('2028-02-29', '2028-03-01', 'year')).toBe('2027-02-28 2027-03-01');
    expect([c('2026-12-27', '2026-12-27', 'prev'), c('2026-12-01', '2026-12-10', 'prev')]).toEqual(['2026-12-26 2026-12-26', '2026-11-21 2026-11-30']);
  });
  it('theo kênh: thuần trừ hàng trả, trung bình trên đơn, tỉ trọng, phần trăm so kỳ trước; kênh chỉ có ở kỳ so vẫn hiện; nhiều nhất trước', () => {
    const s = (code: string, orders: number, total: string, returns = '0') => ({ code, name: code + '!', orders, total, returns });
    const r = channelRows(d({ by_source: [s('B', 0, '0', '50000'), s('A', 3, '1000000', '150000')] }), d({ by_source: [s('A', 1, '1000000'), s('C', 1, '30000')] }));
    expect(r).toEqual([{ code: 'A', name: 'A!', orders: 3, returns: '150000', net: '850000', avg: '333333', share: 106.3, prevNet: '1000000', change: -15 }, { code: 'C', name: 'C!', orders: 0, returns: '0', net: '0', avg: null, share: 0, prevNet: '30000', change: -100 }, { code: 'B', name: 'B!', orders: 0, returns: '50000', net: '-50000', avg: null, share: -6.2, prevNet: '0', change: null }]);
    expect(channelRows(d({ by_source: [s('A', 1, '10')] }), null)[0]).toMatchObject({ prevNet: '0', change: null, share: 100 });
  });
  it('địa chỉ giữ khoảng ngày và kỳ so; phần lạ về hôm nay và cùng kỳ tháng trước; bảng sản phẩm có tổng', () => {
    const x = { from: '2026-12-01', to: '2026-12-27', so: 'year' as const }, nay = { from: '2026-12-27', to: '2026-12-27', so: 'month' };
    expect([overviewOf(overviewHash(x), '2026-12-28'), overviewOf('#/tong-quan?so=la', '2026-12-27'), overviewHash({ ...x, so: 'month' })]).toEqual([x, nay, '#/tong-quan?tu=2026-12-01&den=2026-12-27']);
    expect(['#/tong-quan', '#/tong-quan?tu=1', '#/tong-quanh', '#/bao-cao'].map(isOverviewHash)).toEqual([true, true, false, false]);
    expect(topGrid(d({ top: [{ sku: 'a', name: 'A', qty: '1.2345', total: '10' }, { sku: 'b', name: 'B', qty: '2', total: '5' }] }))).toMatchObject({ total: 2, size: 0, sums: { qty: '3.2345', total: '15' } });
  });
});
