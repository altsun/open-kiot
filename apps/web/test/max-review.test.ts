// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 07:54 PM Johnny Chu - Chu Hoàng Anh] L4-MAN-DMD — model phần duyệt phiếu tồn max: ai thấy, ô chốt, số gửi đi.
import { describe, expect, it } from 'vitest';
import type { MaxDoc, MaxLine } from '../src/model/stock/max-api';
import { finalCells, reviewable, reviewRows, waitCount } from '../src/model/stock/max-review';

const f = {}, cell = (chi_nhanh: string, proposed_max: string, final_max: string | null = null) => ({ chi_nhanh, proposed_max, final_max, applied: false });
const line = (p: Partial<MaxLine>): MaxLine => ({ line_key: 'a', item_id: 'I', sku: 'SUA', name: 'Sữa', unit: 'Hộp', pack: null, ncc_sku: '', note: '', current_max: null, avg_per_day: null, suggested_max: null, cells: [cell('CN1', '1200')], ...p });
const moi = line({ line_key: 'b', item_id: null, sku: '', name: 'Hàng mới', cells: [cell('CN1', '6'), cell('CN2', '4')] });

describe('duyệt phiếu tồn max', () => {
  it('chỉ người được duyệt thấy phần duyệt: phiếu chờ duyệt, hoặc đã duyệt mà còn dòng chờ gắn mã', () => {
    const d = (status: MaxDoc['status'], ...lines: MaxLine[]) => ({ status, lines });
    expect([d('submitted', line({})), d('approved', line({}), moi), d('approved', line({})), d('draft', moi), d('cancelled', moi)].map((x) => reviewable(x, true))).toEqual([true, true, false, false, false]);
    expect([d('submitted', line({})), d('approved', moi)].map((x) => reviewable(x, false))).toEqual([false, false]);
    expect(waitCount({ lines: [line({}), moi] })).toBe(1);
  });
  it('mỗi chi nhánh một ô, điền sẵn số đề nghị; chỉ gửi ô chốt khác số đề nghị', () => {
    const rows = (typed = {}) => reviewRows({ lines: [line({}), moi] }, typed, f);
    expect(rows().map((r) => [r.key, r.text, r.first])).toEqual([['CN1|a', '1.200', true], ['CN1|b', '6', true], ['CN2|b', '4', false]]);
    expect(finalCells(rows(), f)).toEqual({ cells: [] });
    expect(finalCells(rows({ 'CN1|a': '1200,0', 'CN2|b': '0' }), f)).toEqual({ cells: [{ line_key: 'b', chi_nhanh: 'CN2', max: '0' }] });
  });
  it('ô trống hoặc gõ sai thì chưa duyệt được, báo mã đầu tiên và số lỗi còn lại; hàng chưa có mã báo bằng tên', () => {
    const rows = (typed: object) => reviewRows({ lines: [line({}), moi] }, typed as Record<string, string>, f);
    expect(finalCells(rows({ 'CN1|a': ' ', 'CN2|b': 'x' }), f)).toEqual({ bad: 'SUA', more: 1 });
    expect(finalCells(rows({ 'CN1|b': '-1' }), f)).toEqual({ bad: 'Hàng mới', more: 0 });
  });
});
