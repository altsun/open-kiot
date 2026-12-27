// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 08:15 PM Johnny Chu - Chu Hoàng Anh] L4-BCB-2 — URL, khoảng ngày, cột, lọc, dòng tổng, Excel và tải đủ trang của nhóm màn Báo cáo.
import { describe, expect, it } from 'vitest';
import type { CollectRow, DocRow, Got, LineRow } from '../src/model/report/api';
import { collectCols, DAY_COLS, DOC_COLS, expText, groupCols, lineCols, lotText, methodName } from '../src/model/report/columns';
import { EXPORT_MAX, filterRows, footOf, gridSheet, loadAll, percent, show } from '../src/model/report/grid';
import { quickRange } from '../src/model/report/range';
import { isReportHash, queryHash, reportOf } from '../src/model/report/route';
import { num } from '../src/model/stock/sheet';
import { saleT } from '../src/i18n/sale';

const w = { t: saleT('vi'), f: { locale: 'vi-VN' } }, start = () => ({ from: '2026-12-27', to: '2026-12-27' });
const who = { created_by: 'user:7', created_by_name: 'Lan', partner_code: 'KH1', partner_name: 'Chị Hoa', partner_phone: '0900', methods: ['TM', 'offset', 'debt'], source_name: 'Zalo', note: 'gói quà', sale_branch: 'CN9' };
const dong = (o: Partial<LineRow> = {}): LineRow => ({ ...who, key: 'a', is_return: false, sale_id: 's', doc: 'B1', created_at: '2026-12-27T03:00:00Z', sku: '0012', name: 'Sữa đặc', group: 'Sữa', unit: 'Lon', qty: '2.5', price: '150000', discount: '0', gross: '375000', revenue: '375000', lots: [], ...o });
const o1 = (c: { k: string; get: (r: never, x: typeof w) => string }[], k: string, r: unknown) => c.find((x) => x.k === k)!.get(r as never, w);

describe('L4-BCB địa chỉ và khoảng ngày', () => {
  it('địa chỉ giữ đủ ô lọc để F5 và quay lại vẫn đúng; phần lạ về mặc định', () => {
    const q = { from: '2026-12-01', to: '2026-12-05', kind: 'all' as const, q: 'chị hoa', method: 'CK', groups: ['A', 'B'], page: 3 };
    expect(reportOf(queryHash('phieu', q), start)).toEqual({ id: 'phieu', query: q });
    expect(reportOf('#/bao-cao/la?loai=x&trang=-2', start)).toEqual({ id: 'dong', query: { ...start(), kind: 'sale', q: '', method: '', groups: [], page: 1 } });
    expect(reportOf('#/bao-cao/thu?tu=', start).query.from).toBe('');
    expect([isReportHash('#/bao-cao'), isReportHash('#/bao-cao/thu?tu=1'), isReportHash('#/bao-caox')]).toEqual([true, true, false]);
  });
  it('chọn nhanh: hôm nay, 7 ngày tính cả hôm nay, tháng này tới hôm nay, trọn tháng trước kể cả qua năm', () => {
    expect((['today', '7d', 'this_month', 'last_month'] as const).map((k) => quickRange(k, '2027-01-03'))).toEqual([{ from: '2027-01-03', to: '2027-01-03' }, { from: '2026-12-28', to: '2027-01-03' }, { from: '2027-01-01', to: '2027-01-03' }, { from: '2026-12-01', to: '2026-12-31' }]);
    expect(quickRange('last_month', '2028-03-31')).toEqual({ from: '2028-02-01', to: '2028-02-29' });
  });
});
describe('L4-BCB cột', () => {
  it('cột Trả lại chỉ có khi xem Tất cả; không báo cáo nào có cột giá vốn', () => {
    expect([lineCols('sale'), lineCols('return'), lineCols('all')].map((c) => c.some((x) => x.k === 'returned'))).toEqual([false, false, true]);
    expect([...lineCols('all'), ...DOC_COLS].map((c) => w.t(`rp_${c.k}`)).filter((x) => /vốn|rp_/i.test(x))).toEqual([]);
  });
  it('hình thức hiện bằng tên, mã lạ hiện chính mã; đối trừ đổi hàng và ghi nợ có tên riêng; mã nhân viên bỏ tiền tố', () => {
    expect([methodName('CK', w), methodName('MOMO', w), o1(lineCols('sale'), 'payment', dong())]).toEqual(['Chuyển khoản', 'MOMO', 'Tiền mặt, Đối trừ (đổi hàng), Ghi nợ']);
    expect([o1(lineCols('sale'), 'cashier_id', dong()), o1(lineCols('sale'), 'channel', dong())]).toEqual(['7', 'Zalo']);
  });
  it('dòng một lô chỉ ghi số lô, nhiều lô kèm số lượng; hạn dùng trùng chỉ ghi một lần, lô không hạn bỏ qua', () => {
    const lots = [{ lot_no: 'L1', exp_date: '2027-03-01', qty: '2' }, { lot_no: 'L2', exp_date: '2027-03-01', qty: '1.5' }, { lot_no: 'L3', exp_date: null, qty: '1' }];
    expect([lotText({ lots: [] }, w), lotText({ lots: lots.slice(0, 1) }, w), lotText({ lots }, w), expText({ lots })]).toEqual(['', 'L1', 'L1 (2), L2 (1,5), L3 (1)', '01/03/2027']);
  });
  it('phiếu trả: Tổng tiền dương, Doanh thu âm, có Shop bán gốc, lý do NTH1; phiếu bán thì để trống hai ô trả', () => {
    const d: DocRow = { ...who, key: 'k', is_return: true, sale_id: 's', doc: 'T1', created_at: '2026-12-27T03:00:00Z', total: '-90000', paid: '90000', debt: '0', manual_gift: false }, xem = (r: DocRow) => ['reason', 'returned', 'origin', 'manual_gift', 'total', 'revenue'].map((k) => o1([...DOC_COLS], k, r));
    expect([xem(d), xem({ ...d, is_return: false, total: '90000', manual_gift: true })]).toEqual([['NTH1', 'Có', 'CN9', '', '90000', '-90000'], ['XBA', '', '', 'Có', '90000', '90000']]);
  });
  it('khoản thu: tiền mặt lý do TBHTM, còn lại TTBHK; thu nợ hiện ghi chú của phiếu; phiếu trừ nhiều đơn không có ngày phiếu bán', () => {
    const r: CollectRow = { key: 'k', kind: 'sale', receipt_no: 'P', received_at: '2026-12-27T03:00:00Z', sale_id: 's', sale_no: 'B1', sale_at: '2026-12-27T03:00:00Z', amount: '5', method: 'TM', bank: 'VCB 222', partner_code: '', partner_name: '', sale_branch: 'CN9', note: '', created_by_name: 'Lan' };
    const xem = (x: CollectRow) => ['collect_reason', 'collect_note', 'type', 'branch', 'sale_branch', 'bank', 'collect_total'].map((k) => o1(collectCols('CN1'), k, x));
    expect([xem(r), xem({ ...r, kind: 'debt', method: 'CK', note: 'trả bớt' }), o1(collectCols(''), 'sale_date', { ...r, sale_at: null })]).toEqual([['TBHTM', 'Thanh toán ngay', 'Thu tiền lúc bán', 'CN1', 'CN9', 'VCB 222', '5'], ['TTBHK', 'trả bớt', 'Thu nợ', 'CN1', 'CN9', 'VCB 222', '5'], '']);
  });
  it('kiểu hiển thị chỉ ẩn cột số', () => { expect((['all', 'qty', 'revenue'] as const).map((d) => groupCols(d).map((c) => c.k).join())).toEqual(['sku,name,group,quantity,revenue', 'sku,name,group,quantity', 'sku,name,group,revenue']); });
});
describe('L4-BCB bảng', () => {
  const cols = lineCols('sale'), a = dong(), b = dong({ key: 'b', sku: '9', name: 'Khăn', qty: '1', price: '20000', gross: '20000', revenue: '-20000' });
  it('ô chữ bỏ dấu và chứa là khớp; ô số chỉ so chữ số nên gõ 150.000 vẫn khớp, gõ chữ thì không khớp dòng nào', () => {
    const loc = (f: Record<string, string>) => filterRows([a, b], cols, f, w).map((x) => x.key);
    expect([loc({ name: 'SUA' }), loc({ price: '150.000' }), loc({ price: 'abc' }), loc({ name: 'khan', price: '20' }), loc({ name: '  ' })]).toEqual([['a'], ['a'], [], ['b'], ['a', 'b']]);
  });
  it('chân bảng lấy tổng máy chủ của cả khoảng; đang lọc cột thì cộng các dòng đang hiện; cột SL theo ĐVT bán không cộng', () => {
    const c = (k: string) => cols.find((x) => x.k === k)!;
    expect([footOf(c('revenue'), [a, b], { revenue: '999' }, w), footOf(c('revenue'), [a, b], null, w), footOf(c('qty'), [a, b], null, w), footOf(c('revenue'), [a], {}, w)]).toEqual(['999', '355000', null, null]);
    const ngay = (share: string) => footOf(DAY_COLS[3]!, [{ date: '2026-12-27', qty: '0', revenue: '0', share }], {}, w);
    expect([ngay('100'), ngay('0'), percent('33.3', w.f), show('percent', '100', w.f)]).toEqual(['100', '0', '33,30%', '100,00%']);
  });
  it('Excel: STT, mã giữ số 0 đầu, ô số mang giá trị gốc, tỉ trọng là chữ, dòng cuối là tổng của các dòng xuất', () => {
    const s = gridSheet(cols, [a, b], 'rp_u_lines', w);
    expect([s.length, s[0]!.slice(0, 3), s[1]!.slice(0, 3), s[3]!.slice(0, 2)]).toEqual([4, ['STT', 'Mã hàng', 'Tên hàng'], [num('1'), '0012', 'Sữa đặc'], ['', 'Tổng 2 dòng']]);
    expect(s[1]!.slice(6, 9)).toEqual([num('2.5'), 'Lon', num('150000')]);
    expect(s[3]!.slice(10, 12)).toEqual([num('395000'), num('355000')]);
    expect(gridSheet(DAY_COLS, [{ date: '2026-12-27', qty: '1', revenue: '5', share: '100' }], 'rp_u_days', w)).toEqual([['STT', 'Ngày', 'Số lượng', 'Doanh thu', 'Tỉ trọng'], [num('1'), '27/12/2026', num('1'), num('5'), '100,00%'], ['', 'Tổng 1 ngày', num('1'), num('5'), '100,00%']]);
  });
  it('tải đủ mọi trang theo thứ tự; quá 20.000 dòng thì dừng ngay ở trang đầu, đúng 20.000 thì vẫn xuất', async () => {
    const hoi: number[] = [], trang = (tong: number, size: number) => (page: number): Promise<Got<number>> => { hoi.push(page); return Promise.resolve({ branch: '', total: tong, page, size, sums: {}, items: Array.from({ length: Math.max(0, Math.min(size, tong - (page - 1) * size)) }, (_, i) => (page - 1) * size + i) }); };
    expect([await loadAll(trang(5, 2)), hoi.splice(0)]).toEqual([{ rows: [0, 1, 2, 3, 4] }, [1, 2, 3]]);
    expect([await loadAll(trang(4, 2)), hoi.splice(0)]).toEqual([{ rows: [0, 1, 2, 3] }, [1, 2]]);
    expect([await loadAll(trang(EXPORT_MAX + 1, 500)), hoi.splice(0)]).toEqual([{ tooMany: 20_001 }, [1]]);
    expect(((await loadAll(trang(EXPORT_MAX, 10_000))) as { rows: number[] }).rows).toHaveLength(20_000);
  });
});
