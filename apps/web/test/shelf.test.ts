// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 05:18 PM Johnny Chu - Chu Hoàng Anh] L4-MAN-KE — đọc bảng tính và luật xếp kệ. Kỳ vọng theo open-pos@104b3075 react/src/features/thietLap/thietLap.test.tsx.
import { describe, expect, it } from 'vitest';
import type { StockRow } from '../src/model/stock/api';
import { fromGroups, moveShelf, moveSku, parseShelves, shelf, splitShelf, stockOfShop, templateSheet, unplaced, type EditShelf } from '../src/model/stock/shelf';
import { sheetHtml } from '../src/model/stock/sheet';
import { BookError, readBook } from '../src/model/stock/workbook';
import { xlsxOf, zip } from './xlsx-mau';

const bytes = (s: string) => new TextEncoder().encode(s), xem = (l: readonly EditShelf[]) => l.map((s) => [s.name, ...s.skus]);
const dong = (sku: string, group: string, qty = '1', kho = 'K1') => ({ sku, name: `Hàng ${sku}`, group, qty, kho } as StockRow);
const KHO = stockOfShop([dong('0100', 'Tã'), dong('0002', ''), dong('0050', 'Sữa', '1.5'), dong('0010', 'Sữa'), dong('0050', 'Sữa', '2.25', 'K2')]);

describe('L4-MAN-KE xếp kệ', () => {
  it('thứ tự mặc định theo nhóm hàng rồi theo mã, chưa có nhóm thì cuối; mã nằm nhiều kho cộng tồn', () => {
    expect(KHO.order).toEqual(['0010', '0050', '0100', '0002']);
    expect(KHO.products.get('0050')).toEqual({ name: 'Hàng 0050', group: 'Sữa', qty: '3.75' });
    expect(fromGroups(KHO, 'Chưa phân nhóm').map((s) => [s.name, s.closed, ...s.skus])).toEqual([['Sữa', true, '0010', '0050'], ['Tã', true, '0100'], ['Chưa phân nhóm', true, '0002']]);
    expect(unplaced(KHO.order, [{ name: 'x', skus: ['0050', 'LA'] }])).toEqual(['0010', '0100', '0002']);
  });
  it('chuyển mã: chèn trước một mã, cuối kệ, sang kệ khác, từ ngoài vào; thả lên chính nó hoặc kệ không có thì giữ nguyên', () => {
    const l = [shelf('A', ['1', '2', '3']), shelf('B', ['4'])], [a, b] = [l[0]!.id, l[1]!.id];
    expect(xem(moveSku(l, '3', a, '1'))).toEqual([['A', '3', '1', '2'], ['B', '4']]);
    expect(xem(moveSku(l, '1', a, '3'))).toEqual([['A', '2', '1', '3'], ['B', '4']]);
    expect(xem(moveSku(l, '2', b))).toEqual([['A', '1', '3'], ['B', '4', '2']]);
    expect(xem(moveSku(l, 'moi', b, '4'))).toEqual([['A', '1', '2', '3'], ['B', 'moi', '4']]);
    expect([moveSku(l, '2', a, '2'), moveSku(l, '2', 'khong-co')].map(xem)).toEqual([xem(l), xem(l)]);
  });
  it('đổi chỗ kệ hai chiều; ra ngoài danh sách thì giữ nguyên; tách kệ từ một mã, mã đầu kệ thì không tách', () => {
    const l = [shelf('A', ['1', '2', '3']), shelf('B', ['4']), shelf('C', [])];
    expect([moveShelf(l, 0, 2), moveShelf(l, 2, 0), moveShelf(l, 0, -1), moveShelf(l, 2, 3)].map((x) => x.map((s) => s.name).join(''))).toEqual(['BCA', 'CAB', 'ABC', 'ABC']);
    expect(xem(splitShelf(l, l[0]!.id, '2', 'Mới'))).toEqual([['A', '1'], ['Mới', '2', '3'], ['B', '4'], ['C']]);
    expect(xem(splitShelf(l, l[0]!.id, '1', 'Mới'))).toEqual(xem(l));
  });
});

describe('L4-MAN-KE đọc bảng kệ', () => {
  const doc = (rows: string[][]) => { const r = parseShelves(rows, KHO.products, 'Thứ tự kiểm', 'Kệ 1'); return 'error' in r ? r.error : { ke: xem(r.shelves), count: r.count, dup: r.dup, unknown: r.unknown, names: [...r.names] }; };
  it('tiêu đề nằm dưới vài dòng; ô Kệ trống lấy kệ dòng trên; mã trùng giữ lần đầu; mã lạ giữ lại kèm tên trong tệp', () => {
    expect(doc([['DANH SÁCH'], [], ['Tên hàng', 'MÃ HÀNG ', 'Kệ'], ['', '0010', ''], ['', '0050', 'Tủ kính'], ['Hàng lạ', 'LA1', ''], ['', '0010', 'Tủ kính'], ['', '', 'Quầy sau'], ['', '0100', ''], ['', '0002', 'Tủ kính']]))
      .toEqual({ ke: [['Kệ 1', '0010'], ['Tủ kính', '0050', 'LA1', '0002'], ['Quầy sau', '0100']], count: 5, dup: 1, unknown: 1, names: [['LA1', 'Hàng lạ']] });
  });
  it('không có cột Kệ thì vào một kệ; thiếu cột Mã hàng trong 20 dòng đầu, hoặc không có mã nào thì báo', () => {
    expect(doc([['Mã', 'Kệ'], ['0050', 'K'.repeat(70)]])).toMatchObject({ ke: [['K'.repeat(60), '0050']] }); // tên dài hơn 60 ký tự thì máy chủ cũng cắt
    expect(doc([['SKU'], ['0050'], ['0010']])).toMatchObject({ ke: [['Thứ tự kiểm', '0050', '0010']] });
    expect([doc([['Tên', 'Kệ'], ['a', 'b']]), doc([...Array.from({ length: 20 }, () => ['']), ['Mã hàng'], ['1']]), doc([['Mã hàng'], [' ']])]).toEqual(['no_header', 'no_header', 'no_sku']);
  });
  it('tệp mẫu xuất ra rồi nhập lại nguyên vẹn: đúng kệ, giữ số 0 đầu, mã chưa xếp theo kệ cuối', async () => {
    const mau = templateSheet([shelf('Tủ <1> & "2"', ['0050']), shelf('B', ['0010'])], ['0100'], KHO, ['Mã hàng', 'Tên hàng', 'Kệ']);
    expect(doc(await readBook(bytes(sheetHtml(mau))))).toMatchObject({ ke: [['Tủ <1> & "2"', '0050'], ['B', '0010', '0100']], unknown: 0 });
  });
});

describe('L4-MAN-KE đọc tệp', () => {
  const loi = async (b: Uint8Array) => readBook(b).then(() => 'đọc được', (e) => (e instanceof BookError ? e.code : e));
  it('.xlsx: trang tính đầu theo thứ tự trên thanh trang, ô trống ở giữa vẫn đúng cột, mã chữ giữ số 0, mã vạch số không thành dạng mũ', async () => {
    expect(await readBook(xlsxOf([['Mã hàng', '', 'Kệ'], ['0012', '', 'A & <B>'], [8930000000017, 'x']]))).toEqual([['Mã hàng', '', 'Kệ'], ['0012', '', 'A & <B>'], ['8930000000017', 'x']]);
    const goc = { 'xl/worksheets/sheet1.xml': '<x:worksheet><x:row><x:c t="inlineStr"><x:is><x:r><x:t>Mã</x:t></x:r><x:r><x:t> hàng</x:t></x:r><x:rPh><x:t>bỏ</x:t></x:rPh></x:is></x:c><x:c><x:v>8.930000000017E+12</x:v></x:c><x:c r="D1" t="str"><x:v>0&#49;</x:v></x:c></x:row></x:worksheet>' };
    expect(await readBook(zip(goc, true))).toEqual([['Mã hàng', '8930000000017', '', '01']]);
  });
  it('.csv: tự nhận dấu ngăn, ô có dấu ngoặc kép, BOM, UTF-16', async () => {
    const b = [['Mã hàng', 'Kệ'], ['0012', 'Tủ "1"; dưới'], ['']];
    expect(await readBook(bytes('\ufeffMã hàng;Kệ\r\n0012;"Tủ ""1""; dưới"\r\n'))).toEqual(b);
    const u = new Uint8Array(Buffer.from('\ufeffMã hàng\tKệ\n0012\tA', 'utf16le'));
    expect(await readBook(u)).toEqual([['Mã hàng', 'Kệ'], ['0012', 'A']]);
  });
  it('tệp hỏng, tệp trống, .xls đời cũ, tệp không phải bảng tính thì báo riêng', async () => {
    const x = xlsxOf([['a']]);
    expect([await loi(new Uint8Array()), await loi(new Uint8Array([0xd0, 0xcf, 0x11, 0xe0])), await loi(x.slice(0, 60)), await loi(zip({ 'word/document.xml': '<w/>' })), await loi(new Uint8Array([0x89, 0x50, 0, 1]))]).toEqual(['empty', 'xls_old', 'broken', 'broken', 'broken']);
  });
});
