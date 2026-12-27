// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 06:32 PM Johnny Chu - Chu Hoàng Anh] L4-MAN-DN — model form đề nghị điều chuyển và nhập Excel. Ca và số theo open-pos@104b3075:react/src/features/khoChuyen/requestForm.ts và TransferRequestFormPage.test.tsx.
import { describe, expect, it } from 'vitest';
import { baseOf, bodyOf, EMPTY_HEAD, findPlaces, fromRequest, lineValue, maxOf, newLine, pickItem, problemOf, resolvePlace, setText, setUnit, type Head, type ReqLine } from '../src/model/stock/request';
import { chunks, type Receive, type RequestItem } from '../src/model/stock/request-api';
import { importDate, importQty, matchImport, readImport, type ImportRow } from '../src/model/stock/request-import';
import type { StockRequest } from '../src/model/stock/transfer-api';

const F = {}, item = (sku: string, qty: string, more: Partial<RequestItem> = {}): RequestItem => ({ item_id: `I-${sku}`, sku, name: `Hàng ${sku}`, unit: 'Lon', qty, barcodes: [], price: '10000', units: [{ unit: 'Lon', ratio: '1', price: '10000' }, { unit: 'Thùng', ratio: '24', price: '230000' }], ...more });
const A = item('A', '50'), line = (key: string, text: string, p = A): ReqLine => newLine(p, key, text);
const places: Receive[] = [{ chi_nhanh: null, kho: 'KTONG', is_parent: true }, { chi_nhanh: 'HN01', kho: 'KHN', is_parent: false }, { chi_nhanh: 'ĐÀ-NẴNG', kho: 'KDN', is_parent: false }], head = (p: Partial<Head> = {}): Head => ({ ...EMPTY_HEAD, reason: 'XCKho', text: 'HN01 - KHN', to: places[1]!, ...p });
let n = 0; const id = () => `m${++n}`;

describe('dòng hàng', () => {
  it('tối đa của một dòng = tồn trừ các dòng khác cùng mã, theo ĐVT đang chọn; ĐVT lớn bỏ phần lẻ, ĐVT nhỏ nhất giữ', () => {
    const ls = [line('a', '20'), { ...line('b', '1'), unit: 'Thùng' }, line('c', '9', item('B', '9'))];
    expect(maxOf(ls, ls[0]!, F)).toBe('26'); expect(maxOf(ls, ls[1]!, F)).toBe('1');
    expect(maxOf([line('a', '1', item('A', '2.5'))], line('a', '1', item('A', '2.5')), F)).toBe('2.5');
    expect(maxOf([line('a', '1', item('A', '-3'))], line('a', '1', item('A', '-3')), F)).toBe('0');
  });
  it('gõ quá tồn thì kéo về mức còn lại và báo; gõ trong mức thì giữ nguyên chữ; đổi ĐVT tính lại mức', () => {
    const ls = [line('a', '20'), line('b', '1')], over = setText(ls, 'b', '31', F);
    expect(over.lines.map((l) => l.text)).toEqual(['20', '30']); expect(over.capped?.key).toBe('b');
    expect(setText(ls, 'b', '30', F)).toMatchObject({ capped: null, lines: [{ text: '20' }, { text: '30' }] });
    expect(setText(ls, 'b', '', F).lines[1]!.text).toBe(''); expect(setText(ls, 'b', '1x', F)).toMatchObject({ capped: null, lines: [{}, { text: '1x' }] });
    const u = setUnit([line('a', '5')], 'a', 'Thùng', F);
    expect(u.lines[0]).toMatchObject({ unit: 'Thùng', text: '2' }); expect(u.capped).not.toBeNull(); expect(baseOf(u.lines[0]!, F)).toBe('48');
  });
  it('chọn hàng: hết tồn, đủ tồn thì báo; cho trùng thì thêm dòng, không cho thì cộng 1 ĐVT đang chọn vào dòng đầu', () => {
    expect(pickItem([], item('A', '0'), true, 'x', F)).toEqual({ error: 'out' }); expect(pickItem([line('a', '50')], A, true, 'x', F)).toEqual({ error: 'full' });
    const two = pickItem([line('a', '49')], A, true, 'x', F);
    expect('lines' in two && two.lines.map((l) => [l.key, l.text])).toEqual([['a', '49'], ['x', '1']]);
    const box = [{ ...line('a', '1'), unit: 'Thùng' }, line('b', '2')], plus = pickItem(box, A, false, 'x', F);
    expect('lines' in plus && plus.lines.map((l) => [l.key, l.text])).toEqual([['a', '2'], ['b', '2']]);
    expect(pickItem([{ ...line('a', '1'), unit: 'Thùng' }, line('b', '3')], A, false, 'x', F)).toEqual({ error: 'full' }); // 48 + 3 > 50
    expect(pickItem([line('a', '49'), line('b', '1')], A, false, 'x', F)).toEqual({ error: 'full' });
  });
  it('đơn giá và thành tiền theo ĐVT đang chọn; số đọc không ra thì không có thành tiền', () => {
    expect(lineValue(line('a', '3'), F)).toBe('30000'); expect(lineValue({ ...line('a', '2'), unit: 'Thùng' }, F)).toBe('460000'); expect(lineValue(line('a', 'x'), F)).toBeNull();
  });
});

describe('đầu phiếu', () => {
  it('chi nhánh nhận: khớp nhãn hoặc đúng mã không phân biệt hoa thường; lọc theo từng từ, không dấu; mã lẻ không tự khớp', () => {
    expect(resolvePlace(places, ' hn01 ')).toBe(places[1]); expect(resolvePlace(places, 'HN01 - KHN')).toBe(places[1]); expect(resolvePlace(places, 'ktong')).toBe(places[0]);
    expect(resolvePlace(places, 'HN')).toBeNull(); expect(resolvePlace(places, '')).toBeNull();
    expect(findPlaces(places, 'da nang')).toEqual([places[2]]); expect(findPlaces(places, 'khn hn')).toEqual([places[1]]); expect(findPlaces(places, '')).toHaveLength(3);
  });
  it('chặn lưu theo thứ tự: số sai, vượt tồn, chi nhánh không khớp, chưa chọn chi nhánh, không có dòng', () => {
    const over = [line('a', '30'), line('b', '30')];
    expect(problemOf(head({ to: null }), [line('a', 'x'), ...over], F)).toEqual({ key: 'dn_bad_qty', skus: 'A' }); expect(problemOf(head({ to: null }), over, F)).toEqual({ key: 'dn_over', skus: 'A' });
    expect(problemOf(head({ to: null }), [], F)).toEqual({ key: 'dn_bad_place' }); expect(problemOf(head({ to: null, text: ' ' }), [], F)).toEqual({ key: 'dn_need_place' });
    expect(problemOf(head(), [line('a', '0'), line('b', '')], F)).toEqual({ key: 'dn_need_line' }); expect(problemOf(head(), [line('a', '0'), line('b', '1')], F)).toBeNull();
  });
  it('nội dung gửi: quy về ĐVT nhỏ nhất, bỏ dòng 0, lô chỉ đi khi đã chọn; kho tổng gửi mã kho', () => {
    const ls = [{ ...line('a', '2'), unit: 'Thùng', note: ' gấp ', lot_no: 'L1', exp_date: null }, line('b', '0'), { ...line('c', '1'), lot_no: 'L2' }, line('d', '1')];
    expect(bodyOf('CN1', head({ note: ' x ' }), ls, F)).toEqual({ chi_nhanh: 'CN1', to_chi_nhanh: 'HN01', partner_code: '', partner_name: '', reason_code: 'XCKho', note: 'x', lines: [
      { line_key: 'a', item_id: 'I-A', qty: '48', note: 'gấp', lot_no: 'L1', exp_date: null }, { line_key: 'c', item_id: 'I-A', qty: '1', note: '', lot_no: 'L2' }, { line_key: 'd', item_id: 'I-A', qty: '1', note: '' }] });
    const up = bodyOf(null, head({ to: places[0]! }), [line('a', '1')], F);
    expect(up).toMatchObject({ to_kho: 'KTONG' }); expect(up).not.toHaveProperty('to_chi_nhanh'); expect(up).not.toHaveProperty('chi_nhanh');
  });
  it('mở để sửa: giữ khoá dòng, lô, ghi chú; tồn lấy lại; hàng ngừng dùng thì tồn 0 nên chưa lưu được; nơi nhận không còn thì phải chọn lại', () => {
    const r = { to_branch: 'HN01', to_kho: 'KHN', partner_code: 'K1', partner_name: 'Lan', reason_code: 'XCKho', note: 'n', lines: [
      { line_key: 'x', item_id: 'I-A', sku: 'A', name: 'Hàng A', unit: 'Lon', qty_base: '30', stock_at: '40', note: 'g', lot_no: 'L1', exp_date: '2027-01-02' }, { line_key: 'y', item_id: 'I-CU', sku: 'CU', name: 'Hàng cũ', unit: 'Cái', qty_base: '1', stock_at: '1', note: '' }] } as unknown as StockRequest;
    const got = fromRequest(r, places, [A], F);
    expect(got.head).toEqual({ text: 'HN01 - KHN', to: places[1], partner_code: 'K1', partner_name: 'Lan', reason: 'XCKho', note: 'n' });
    expect(got.lines[0]).toMatchObject({ key: 'x', text: '30', stock: '50', note: 'g', lot_no: 'L1', exp_date: '2027-01-02' }); expect(problemOf(got.head, got.lines, F)).toEqual({ key: 'dn_over', skus: 'CU' });
    expect(fromRequest({ ...r, to_branch: 'HN99' }, places, [A], F).head).toMatchObject({ to: null, text: 'HN99 - KHN' });
    expect(fromRequest({ ...r, to_branch: null, to_kho: 'KTONG' }, places, [A], F).head.to).toBe(places[0]);
  });
  it('hỏi theo mã: bỏ trùng, cắt lượt theo độ dài, bỏ mã có dấu phẩy', () => {
    expect(chunks(['A', ' A', 'B', '', 'C,D'], 100)).toEqual(['A,B']); expect(chunks(['AAAA', 'BBBB', 'CCCC'], 10)).toEqual(['AAAA,BBBB', 'CCCC']);
  });
});

describe('nhập Excel', () => {
  const row = (p: Partial<ImportRow>): ImportRow => ({ row: 2, sku: 'A', name: '', qty: '1', unit: '', note: '', lot_no: '', exp_date: '', error: '', ...p });
  it('số và ngày: kiểu Việt, kiểu Anh, số Excel tính ra, số ngày của Excel; ngày không có thật thì báo', () => {
    expect(['1.500,5', '1,5', '1500.5', '12', '0.30000000000000004', ' 1 000 '].map(importQty)).toEqual(['1500.5', '1.5', '1500.5', '12', '0.3', '1000']);
    expect(['', 'x', '-1', '1.23456'].map(importQty)).toEqual([null, null, null, null]);
    expect(['5/1/2027', '2027-01-05', '46392', '', '31/02/2027', 'mai'].map(importDate)).toEqual(['2027-01-05', '2027-01-05', '2027-01-05', '', null, null]);
  });
  it('đọc bảng: tên cột có dấu hay không đều nhận; thiếu cột thì không đọc; dòng trống bỏ, dòng thiếu mã, số lượng, ngày sai thì ghi lỗi', () => {
    expect(readImport([['Tên hàng', 'Số lượng'], ['x', '1']])).toBeNull(); expect(readImport([])).toBeNull();
    const got = readImport([['Mã hàng', 'Tên hàng', 'Số lượng', 'Đơn vị', 'Ghi chú', 'Số lô', 'Hạn dùng'], ['A', 'a', '2', 'Lon', 'g', 'L1', '05/01/2027'], ['', '', ''], ['', 'b', '1'], ['C', '', '0'], ['D', '', '1', '', '', 'L', 'mai']])!;
    expect(got[0]).toEqual(row({ name: 'a', qty: '2', unit: 'Lon', note: 'g', lot_no: 'L1', exp_date: '2027-01-05' }));
    expect(got.slice(1).map((r) => [r.row, r.error])).toEqual([[4, 'dn_i_no_sku'], [5, 'dn_i_bad_qty'], [6, 'dn_i_bad_date']]);
    expect(readImport([['SKU', 'SL'], ['A', '1']])).toHaveLength(1);
  });
  it('mỗi mã đúng một mặt hàng (mã hoặc mã vạch, không phân biệt hoa thường); tổng cả lưới không quá tồn; tối đa 5 lỗi', () => {
    const B = item('B', '5', { barcodes: ['893', 'CHUNG'] }), C = item('C', '5', { barcodes: ['CHUNG'] });
    expect(matchImport([row({ sku: '893', qty: '5' })], [], [A, B, C], true, id, F)).toMatchObject({ lines: [{ sku: 'B', text: '5' }] });
    expect(matchImport([row({ row: 7, sku: 'chung' })], [], [A, B, C], true, id, F)).toEqual({ misses: [{ key: 'dn_i_unknown', row: 7, sku: 'chung' }] });
    const full = [line('a', '45')];
    expect(matchImport([row({ sku: 'a', qty: '5' })], full, [A], true, id, F)).toHaveProperty('lines');
    expect(matchImport([row({ qty: '3' }), row({ qty: '3' })], full, [A], true, id, F)).toEqual({ misses: [{ key: 'dn_i_over', sku: 'A', want: '51', have: '50' }] });
    const six = matchImport([1, 2, 3, 4, 5, 6].map((r) => row({ row: r, sku: 'LA' })), [], [A], true, id, F);
    expect('misses' in six && six.misses.length).toBe(5);
  });
  it('trùng mã: giữ riêng từng dòng, hoặc gộp số lượng và nối ghi chú; khác lô thì không gộp', () => {
    const rs = [row({ qty: '1', note: 'x' }), row({ qty: '2.5', note: 'y', lot_no: '' }), row({ qty: '3', lot_no: 'L1', exp_date: '2027-01-05' }), row({ qty: '4', lot_no: 'L2' })];
    const keep = matchImport(rs, [], [A], true, id, F), join = matchImport(rs, [], [A], false, id, F);
    expect('lines' in keep && keep.lines.map((l) => l.text)).toEqual(['1', '2,5', '3', '4']);
    expect('lines' in join && join.lines.map((l) => [l.text, l.note, l.lot_no, l.exp_date])).toEqual([['3,5', 'x; y', '', undefined], ['3', '', 'L1', '2027-01-05'], ['4', '', 'L2', undefined]]);
  });
});
