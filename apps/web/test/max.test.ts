// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 07:16 PM Johnny Chu - Chu Hoàng Anh] L4-MAN-DM — model đăng ký tồn max. Trường hợp lấy từ open-pos@104b3075:react/src/features/thietLap/maxRequest.test.tsx và maxRequest.ts.
import { describe, expect, it } from 'vitest';
import type { ShellT } from '@bizcity/web-shell/i18n-core';
import { detailSheet, foundRows, haveBody, haveRows, hintOf, linesOf, listSheet, mergeRows, newBody, newErrors, newRows, ownDraft, rowOf, sends, typeRow, type NewRow } from '../src/model/stock/max';
import type { MaxDoc, MaxLine, Suggest } from '../src/model/stock/max-api';
import { checkSkus, haveFrom, newFrom, readMax, templateRows } from '../src/model/stock/max-import';

const f = {}, t = ((k: string) => k) as ShellT;
const S = (id: string, max: string | null, avg = '0'): Suggest => ({ item_id: id, sku: `M${id}`, name: `Hàng ${id}`, unit: 'Lon', current_max: max, avg_per_day: avg, window_days: 7, suggested_max: '4' });
const N = (p: Partial<NewRow>): NewRow => ({ key: 'k', name: '', ncc: '', unit: '', pack: '', text: '', note: '', ...p });
const line = (p: Partial<MaxLine>): MaxLine => ({ line_key: 'a', item_id: null, sku: '', name: 'Hàng', unit: 'Hộp', pack: null, ncc_sku: '', note: '', current_max: null, avg_per_day: null, suggested_max: null, cells: [{ chi_nhanh: 'CN1', proposed_max: '12', final_max: null, applied: false }], ...p });
const doc = (p: Partial<MaxDoc>): MaxDoc => ({ doc_ref: 'r', doc_no: 'DKM1', version: 1, kind: 'existing', chi_nhanh: 'CN1', status: 'draft', status_label: 'Nháp', title: 'Tháng này', note: 'gấp', review_note: '', created_by_name: 'Lan', created_at: 'c', updated_at: 'u', approved_by_name: null, approved_at: null, pending_apply: 0, mine: true, lines: [], ...p });

describe('dòng hàng có sẵn', () => {
  it('câu từng dòng: trống bỏ qua, sai thì báo, bằng max hiện tại (chưa có là 0) thì bỏ qua, còn lại mới gửi', () => {
    const h = (text: string, current: string | null) => { const x = hintOf({ text, current }, f); return [x.key, x.from, x.to, sends(x)]; };
    expect([h(' ', '5'), h('abc', '5'), h('-1', '5')]).toEqual([['mx_h_none', '', '', false], ['mx_h_bad', '', '', false], ['mx_h_bad', '', '', false]]);
    expect([h('5,0', '5'), h('0', null)]).toEqual([['mx_h_same', '5', '5', false], ['mx_h_same', '0', '0', false]]);
    expect([h('7,5', '5'), h('0', '5'), h('9', null)]).toEqual([['mx_h_change', '5', '7.5', true], ['mx_h_change', '5', '0', true], ['mx_h_new', '0', '9', true]]);
  });
  it('gộp: mã đã có giữ số và ghi chú đang gõ; dòng từ gợi ý xoá trắng vẫn còn, dòng tự gõ xoá trắng thì bỏ', () => {
    const cur = [rowOf(S('1', '5'), { text: '8', note: 'tết' })], got = mergeRows(cur, [rowOf(S('1', '6'), { pin: true, text: '2' }), rowOf(S('2', null), { pin: true })]);
    expect(got.map((r) => [r.item_id, r.text, r.note, r.current, r.pin])).toEqual([['1', '8', 'tết', '6', true], ['2', '', '', null, true]]);
    expect(typeRow(got, { ...got[0]!, text: '', note: '' }).map((r) => r.text)).toEqual(['', '']);
    const own = typeRow([], rowOf(S('3', null), { text: '4' }));
    expect(own).toHaveLength(1); expect(typeRow(own, { ...own[0]!, text: '' })).toEqual([]); expect(typeRow(own, { ...own[0]!, text: '', note: 'x' })).toHaveLength(1); expect(typeRow([], rowOf(S('3', null)))).toEqual([]);
  });
  it('bảng xổ: dòng đã gõ lên trước, còn lại theo thứ tự máy chủ, số liệu lấy bản mới', () => {
    const r = foundRows([S('1', null, '3'), S('2', '9', '1'), S('3', null)], [rowOf(S('3', null), { text: '6' }), rowOf(S('2', '1'))]);
    expect(r.map((x) => [x.item_id, x.text, x.current])).toEqual([['3', '6', null], ['1', '', null], ['2', '', '9']]);
  });
  it('dòng gửi đi: chỉ dòng có đổi; có dòng sai thì chặn và đếm lỗi còn lại; không dòng nào đổi thì báo', () => {
    const a = rowOf(S('1', '5'), { text: '1.200', note: ' gấp ' }), same = rowOf(S('2', '5'), { text: '5' }), bad = rowOf(S('3', null), { text: 'x' }), none = rowOf(S('4', null));
    expect(haveBody([a, same, none], f)).toEqual({ lines: [{ line_key: '1', item_id: '1', max: '1200', note: 'gấp' }] });
    expect(haveBody([a, bad, { ...bad, sku: 'M9' }], f)).toEqual({ problem: { key: 'mx_p_bad', sku: 'M3', more: 1 } });
    expect(haveBody([same, none], f)).toEqual({ problem: { key: 'mx_p_none' } });
    expect(haveBody(Array.from({ length: 1001 }, (_, i) => rowOf(S(String(i), null), { text: '1' })), f)).toEqual({ problem: { key: 'mx_p_many' } });
  });
  it('mở nháp để sửa: max hiện tại lấy lúc mở, mã không còn trong danh mục vẫn giữ dòng', () => {
    const d = doc({ lines: [line({ line_key: 'a', item_id: '1', sku: 'M1', current_max: '5', note: 'n' }), line({ line_key: 'b', item_id: '2', sku: 'M2', current_max: '3' })] });
    expect(haveRows(d, [S('1', '7')], f).map((r) => [r.sku, r.current, r.text, r.note])).toEqual([['M1', '7', '12', 'n'], ['M2', '3', '12', '']]);
  });
});
describe('dòng hàng mới', () => {
  it('kiểm dòng: trống bỏ qua; thiếu tên, thiếu max, max sai, quy cách phải lớn hơn 0', () => {
    expect([N({}), N({ name: 'A', text: '3' }), N({ note: 'x' }), N({ name: 'A', text: 'z', pack: '0' }), N({ name: 'A', text: '0', pack: '1,5' })].map((r) => newErrors(r, f))).toEqual([[], [], ['mx_e_name', 'mx_e_max'], ['mx_e_bad', 'mx_e_pack'], []]);
  });
  it('dòng gửi đi: bỏ dòng trống, báo đúng số dòng lỗi; sửa nháp giữ mã đã gắn và số của chi nhánh khác', () => {
    expect(newBody([N({}), N({ name: 'A' })], 'CN1', f)).toEqual({ problem: { key: 'mx_p_new', n: 2, errors: ['mx_e_max'], more: 0 } });
    expect(newBody([N({})], 'CN1', f)).toEqual({ problem: { key: 'mx_p_empty' } });
    expect(newBody([N({ name: ' Sữa ', text: '6', pack: '24', ncc: ' 89 ', unit: 'Hộp' })], 'CN1', f)).toEqual({ lines: [{ line_key: 'k', name: 'Sữa', unit: 'Hộp', ncc_sku: '89', max: '6', note: '', pack: '24' }] });
    const l = line({ item_id: 'I', sku: 'S', pack: '24', cells: [{ chi_nhanh: 'CN2', proposed_max: '4', final_max: null, applied: false }, { chi_nhanh: 'CN1', proposed_max: '12', final_max: null, applied: false }] }), d = doc({ kind: 'new_item', lines: [l] });
    const want = [{ line_key: 'a', name: 'Hàng', unit: 'Hộp', ncc_sku: '', max: '12', note: '', pack: '24', item_id: 'I', cells: [{ chi_nhanh: 'CN2', max: '4' }] }];
    expect(newBody(newRows(d, f), 'CN1', f)).toEqual({ lines: want }); expect(linesOf(d)).toEqual(want);
    expect(linesOf(doc({ lines: [line({ item_id: 'I', note: 'n' })] }))).toEqual([{ line_key: 'a', max: '12', note: 'n', item_id: 'I' }]);
  });
  it('chỉ nháp của chính mình có nút sửa, gửi, huỷ', () => { expect([doc({}), doc({ mine: false }), doc({ status: 'submitted' })].map(ownDraft)).toEqual([true, false, false]); });
});
describe('Excel', () => {
  it('danh sách và chi tiết: số để dạng số, số chốt thay số đề nghị, hàng mới ghi chờ gắn mã', () => {
    const r = { doc_ref: 'r', doc_no: 'DKM1', kind: 'new_item' as const, chi_nhanh: 'CN1', status: 'approved' as const, status_label: 'Đã duyệt', title: 'T', note: '', line_count: 2, unlinked: 1, created_by_name: 'Lan', created_at: 'c', updated_at: 'u', approved_by_name: 'Mai', approved_at: 'd' };
    expect(listSheet([r], (x) => x.toUpperCase(), t)[1]).toEqual(['DKM1', 'mx_k_new_item', 'T', 'CN1', 'Đã duyệt', { n: '2' }, 'Lan', 'C', 'U', 'Mai', 'D']);
    const a = detailSheet(doc({ lines: [line({ sku: 'M1', current_max: '5', suggested_max: '4', avg_per_day: '0.5', cells: [{ chi_nhanh: 'CN1', proposed_max: '12', final_max: '10', applied: true }] })] }), 'CN1', t);
    expect(a[4]).toEqual(['M1', 'Hàng', 'Hộp', { n: '5' }, { n: '4' }, { n: '0.5' }, { n: '10' }, '', 'x']); expect(a[3]).toHaveLength(9); expect(a[0]).toEqual(['mx_no', 'DKM1', 'fund_branch', 'CN1', 'ct_status', 'Nháp']);
    expect(detailSheet(doc({ kind: 'new_item', lines: [line({ ncc_sku: '89' })] }), 'CN1', t)[4]).toEqual(['Hàng', '89', 'Hộp', '', { n: '12' }, 'mx_wait_link', '', '']);
  });
  it('đọc tệp hàng có sẵn: tiêu đề trong 20 dòng đầu, có dấu sao; mã trùng, thiếu, số sai ghi lỗi; mã lạ kiểm theo danh mục; ghi chú và số vào dòng soạn', () => {
    const r = readMax('existing', [['Phiếu tháng này'], ['Mã hàng *', 'Tên hàng', 'Max đề nghị *', 'Ghi chú'], ['m1', '', '1,5', 'tết'], ['', '', '', ''], ['M1', '', '-2', ''], ['', 'x', '', ''], ['M7', '', '3', '']])!;
    expect(r.map((x) => [x.row, x.v.sku, x.v.max, x.errors])).toEqual([[3, 'm1', '1.5', []], [5, 'M1', '-2', ['mx_i_dup', 'mx_i_bad']], [6, '', '', ['mx_i_no_sku', 'mx_i_max']], [7, 'M7', '3', []]]);
    expect(checkSkus(r, [S('1', null)]).map((x) => x.errors.includes('mx_i_unknown'))).toEqual([false, false, false, true]);
    expect(haveFrom([r[0]!], [S('1', '5')], f)).toEqual([expect.objectContaining({ item_id: '1', text: '1,5', note: 'tết', current: '5', pin: false })]);
    expect(readMax('existing', [['Mã hàng', 'Tên hàng']])).toBeNull(); expect(readMax('existing', [...Array.from({ length: 20 }, () => ['x']), ['Mã hàng', 'Max']])).toBeNull();
  });
  it('đọc tệp hàng mới: tên và max bắt buộc, quy cách lớn hơn 0; tệp mẫu của Kiot đọc lại được', () => {
    const r = readMax('new_item', [['Tên hàng', 'Mã hàng NCC / barcode', 'ĐVT', 'Quy cách', 'Max shop', 'Ghi chú'], ['Sữa', '0089', 'Hộp', '24', '1200', 'về'], ['', '1', '', '0', '', '']])!;
    expect(r.map((x) => x.errors)).toEqual([[], ['mx_i_no_name', 'mx_i_max', 'mx_i_pack']]);
    expect(newFrom([r[0]!], () => 'k', f)).toEqual([{ key: 'k', name: 'Sữa', ncc: '0089', unit: 'Hộp', pack: '24', text: '1.200', note: 'về' }]);
    const vi: Record<string, string> = { st_sku: 'Mã hàng', st_name: 'Tên hàng', mx_want: 'Max đề nghị', st_note: 'Ghi chú', mx_ncc: 'Mã NCC / barcode', st_unit_short: 'ĐVT', mx_pack: 'Quy cách', mx_max_shop: 'Max shop' }, tv = ((k: string) => vi[k] ?? k) as ShellT;
    for (const k of ['existing', 'new_item'] as const) expect(readMax(k, templateRows(k, tv).map((x) => x.map((c) => (typeof c === 'string' ? c : c.n))))!.map((x) => x.errors), k).toEqual(k === 'existing' ? [[]] : [[], []]);
  });
});
