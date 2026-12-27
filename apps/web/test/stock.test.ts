// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 04:24 PM Johnny Chu - Chu Hoàng Anh] L4-MAN-TON — lọc, nhóm hàng, kiểm đặc biệt, tổng và tệp Excel của nhóm màn Kho.
import { describe, expect, it } from 'vitest';
import type { Card, LedgerRow, StockRow } from '../src/model/stock/api';
import { cardSheet, groupsOf, ledgerSheet, ledgerTotals, rangeText, reportSheet, reportTotals, signQty, skuCount, specialName, specialOf, specialSheet, viewLedger, viewReport } from '../src/model/stock/rows';
import { isStockHash, stockHash, stockOf } from '../src/model/stock/route';
import { fileStamp, num, sheetFile } from '../src/model/stock/sheet';

const t = (k: string, p?: Record<string, unknown>) => (p ? `${k}(${Object.values(p).join(',')})` : k);
const dong = (o: Partial<StockRow>): StockRow => ({ kho: 'K1', item_id: 'a', sku: '0012', name: 'Sữa đặc', alias: 'SD', group: 'Sữa', unit: 'Lon', qty: '10', in_transit: '0', max: null, need: null, price: '25000', sale_qty: { n: '1', u: 'Thùng', r: '', ru: '', neg: false, text: '1 Thùng' }, ...o });
const A1 = dong({}), A2 = dong({ kho: 'K2', qty: '2.5', in_transit: '3' }), B = dong({ item_id: 'b', sku: '0100', name: 'Tã dán', alias: '', group: 'Tã', unit: 'Gói', qty: '-1.2', max: '5', need: '6.2' }), C = dong({ item_id: 'c', sku: '0200', name: 'Khăn', alias: '', group: '', unit: 'Gói' });
const tatCa = [A1, A2, B, C], xem = { kho: '', groups: [], special: null, filters: {} };

describe('L4-MAN-TON lọc báo cáo tồn', () => {
  it('ô lọc cột không phân biệt dấu, hoa thường; nhiều cột phải khớp cùng lúc; ô toàn dấu cách không lọc', () => {
    expect(viewReport(tatCa, { ...xem, filters: { name: 'TA DAN' } })).toEqual([B]);
    expect(viewReport(tatCa, { ...xem, filters: { sku: '0012', kho: 'k2' } })).toEqual([A2]);
    expect(viewReport(tatCa, { ...xem, filters: { alias: 'sd', unit: 'goi' } })).toEqual([]);
    expect(viewReport(tatCa, { ...xem, filters: { name: 'sua dac' } })).toEqual([A1, A2]);
    expect(viewReport(tatCa, { ...xem, filters: { name: '   ' } })).toEqual(tatCa);
  });
  it('nhóm hàng đếm mã chứ không đếm dòng, xếp theo tiếng Việt; chọn nhiều nhóm lấy hợp; mã chưa có nhóm chỉ hiện khi không chọn', () => {
    expect(groupsOf(tatCa)).toEqual([{ name: 'Sữa', count: 1 }, { name: 'Tã', count: 1 }]);
    expect(viewReport(tatCa, { ...xem, groups: ['Sữa', 'Tã'] })).toEqual([A1, A2, B]);
    expect(viewReport(tatCa, { ...xem, kho: 'K1', groups: ['Sữa'] })).toEqual([A1]);
  });
  it('kiểm đặc biệt chỉ giữ dòng có phát sinh ở đúng kho đó', () => {
    const s = specialOf({ from: '2026-12-01', to: '2026-12-03', items: [{ kho: 'K2', item_id: 'a', summary: 'Xuất bán 2' }] });
    expect(viewReport(tatCa, { ...xem, special: s })).toEqual([A2]);
    expect([specialName(s), specialName({ ...s, to: s.from })]).toEqual(['kiem-dac-biet-20261201-20261203', 'kiem-dac-biet-20261201']);
    expect(specialSheet([A2], s, t)).toEqual([['st_special_title(st_between(01/12/2026,03/12/2026))'], ['st_no', 'st_sku', 'st_name', 'st_kho', 'st_qty', 'st_sale_qty', 'st_moved', 'st_counted'], [num('1'), '0012', 'Sữa đặc', 'K2', num('2.5'), '1 Thùng', 'Xuất bán 2', '']]);
    expect(rangeText('2026-12-01', '2026-12-01', t)).toBe('st_on(01/12/2026)');
  });
  it('dấu của số lượng lẻ tới 4 số: hàng cân không làm hỏng màn', () => {
    expect(['0.125', '-0.0005', '0', '0.0000', '-0', '1500.1255'].map(signQty)).toEqual([1, -1, 0, 0, 0, 1]);
  });
  it('tổng cộng số thập phân không sai số, số âm trừ đi, ô chưa đặt định mức tính là 0; đếm mặt hàng không đếm dòng', () => {
    expect(reportTotals(tatCa)).toEqual({ qty: '21.3', in_transit: '3', max: '5', need: '6.2' });
    expect(skuCount(tatCa)).toBe(3);
  });
});

describe('L4-MAN-TON tệp Excel', () => {
  it('báo cáo tồn: đủ mười hai cột, chưa đặt định mức thì ô trống', () => {
    const [dau, dongA, , dongB] = reportSheet(tatCa, t);
    expect(dau).toHaveLength(12);
    expect(dongA).toEqual([num('1'), '0012', 'Sữa đặc', 'K1', 'SD', num('10'), '1 Thùng', num('25000'), num('0'), '', '', 'Lon']);
    expect(dongB!.slice(5, 11)).toEqual([num('-1.2'), '1 Thùng', num('25000'), num('0'), num('5'), num('6.2')]);
  });
  it('mã giữ số 0 đầu, tên hàng không thành thẻ HTML hay công thức, ô số mang giá trị gốc', () => {
    const f = sheetFile('thu', [['0012', '=1+1', '<b>"x"</b>', num('-1.2'), num(null)]]);
    expect([f.filename, f.content_type]).toEqual(['thu.xls', 'application/vnd.ms-excel; charset=utf-8']);
    expect(f.content).toContain(`<td style="mso-number-format:'\\@'">0012</td><td style="mso-number-format:'\\@'">=1+1</td><td style="mso-number-format:'\\@'">&#60;b&#62;&#34;x&#34;&#60;/b&#62;</td><td x:num="-1.2" sdval="-1.2">-1.2</td><td style="mso-number-format:'\\@'"></td>`);
    expect(fileStamp(new Date(2026, 0, 5, 7, 9))).toBe('202601050709');
  });
  it('sổ kho: mười một cột số theo thứ tự tồn đầu tới tồn cuối, tổng từng cột', () => {
    const so = (o: Partial<LedgerRow>): LedgerRow => ({ kho: 'K1', item_id: 'a', sku: '0012', name: 'Sữa đặc', unit: 'Lon', ton_dau: '1', nhap: '2', nhap_lai: '3', nhap_nb: '4', xuat_nb: '5', xuat_ban: '6', xuat_tra: '7', xuat_dc: '8', dc_signed: '-9', khac: '10', ton_cuoi: '11', ...o });
    const rows = [so({}), so({ kho: 'K2', dc_signed: '-0.5', unit: 'Gói' })];
    expect(ledgerSheet(rows, t)[1]).toEqual([num('1'), '0012', 'Sữa đặc', 'K1', ...['1', '2', '3', '4', '5', '6', '7', '8', '-9', '10', '11'].map(num), 'Lon']);
    expect(ledgerTotals(rows)).toMatchObject({ ton_dau: '2', dc_signed: '-9.5', ton_cuoi: '22' });
    expect([viewLedger(rows, 'K2', {}), viewLedger(rows, '', { unit: 'goi' }), viewLedger(rows, 'K1', { unit: 'goi' })]).toEqual([[rows[1]], [rows[1]], []]);
  });
  it('thẻ kho: dòng tồn đầu kỳ, chiều không phát sinh để trống', () => {
    const c: Card = { from: '', to: '', khos: ['K1'], product: { item_id: 'a', sku: '0012', name: '', unit: '' }, ton_dau: '5', ton_cuoi: '3', by_kho: [], rows: [{ ngay: '2026-12-01T01:00:00Z', kho: 'K1', phieu: 'HD1', doc_ref: 'x', dien_giai: 'Xuất bán', nhap: '0', xuat: '2', ton_luy_ke: '3' }] };
    expect(cardSheet(c, () => 'lúc', t).slice(1)).toEqual([['', '', '', '', 'st_opening', '', '', num('5')], [num('1'), 'lúc', 'K1', 'HD1', 'Xuất bán', '', num('2'), num('3')]]);
  });
});

it('L4-MAN-TON địa chỉ: mở thẳng từng màn, giữ mã hàng có ký tự đặc biệt, địa chỉ lạ về báo cáo tồn', () => {
  expect(stockOf(stockHash('the', 'A/1 &b'))).toEqual({ tab: 'the', sku: 'A/1 &b' });
  expect([stockOf('#/kho'), stockOf('#/kho/so'), stockOf('#/kho/la?ma=')]).toEqual([{ tab: 'ton', sku: '' }, { tab: 'so', sku: '' }, { tab: 'ton', sku: '' }]);
  expect([isStockHash('#/kho'), isStockHash('#/kho/the?ma=1'), isStockHash('#/khoa')]).toEqual([true, true, false]);
});
