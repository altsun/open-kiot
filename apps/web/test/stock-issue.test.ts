// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 04:52 PM Johnny Chu - Chu Hoàng Anh] L4-MAN-XDC — dòng phiếu kho, ĐVT, tồn theo ĐVT, chữ số ở ô lọc, Excel và câu lỗi vượt tồn.
import { describe, expect, it } from 'vitest';
import { firstReason, issueError, issueListSheet, issueSheet, issueTotal } from '../src/model/stock/issue';
import { issueApi, numText, type Issue, type IssueRow } from '../src/model/stock/issue-api';
import { addLine, readStock, readyLines, stockIn, unitsOf, type Line } from '../src/model/stock/lines';
import { num } from '../src/model/stock/sheet';

const f = { locale: 'vi' }, t = (k: string, p?: Record<string, unknown>) => (p ? `${k}(${Object.values(p).join(',')})` : k);
const NUOC = { item_id: 'a', sku: '0012', name: 'Nước dừa', unit: 'Hộp', qty: '67.5', units: [{ unit: 'Thùng', ratio: '24.000000' }, { unit: 'Lốc', ratio: '6' }, { unit: 'Hộp', ratio: '1' }] };

describe('L4-MAN-XDC dòng hàng', () => {
  it('ĐVT: nhỏ nhất đứng đầu rồi tỉ lệ tăng dần; bỏ tên trùng và tỉ lệ không dương', () => {
    expect(unitsOf('Hộp', [...NUOC.units, { unit: 'THÙNG', ratio: '48' }, { unit: 'Hỏng', ratio: '0' }])).toEqual([{ unit: 'Hộp', ratio: '1' }, { unit: 'Lốc', ratio: '6' }, { unit: 'Thùng', ratio: '24.000000' }]);
  });
  it('thêm lại cùng mã thì cộng 1 vào số đang gõ, giữ ĐVT đang chọn; ô đang trống thành 1', () => {
    const mot = addLine([], NUOC, f), doi = [{ ...mot[0]!, unit: 'Thùng', text: '2,5' }];
    expect(mot).toMatchObject([{ sku: '0012', unit: 'Hộp', text: '1', stock: '67.5' }]);
    expect(addLine(doi, NUOC, f)).toMatchObject([{ unit: 'Thùng', text: '3,5' }]);
    expect(addLine([{ ...mot[0]!, text: '' }], NUOC, f)[0]!.text).toBe('1');
    expect(addLine(mot, { ...NUOC, item_id: 'b' }, f)).toHaveLength(2);
  });
  it('tồn theo ĐVT đang chọn, bỏ phần lẻ; tồn âm hiện 0', () => {
    const l = addLine([], NUOC, f)[0]!;
    expect([stockIn(l), stockIn({ ...l, unit: 'Lốc' }), stockIn({ ...l, unit: 'Thùng' }), stockIn({ ...l, stock: '-3' })]).toEqual(['67', '11', '2', '0']);
  });
  it('dòng gửi đi: 0 và trống bỏ qua, số lẻ giữ nguyên, gõ không ra số thì báo mã', () => {
    const l = addLine([], NUOC, f)[0]!, d = (id: string, text: string): Line => ({ ...l, item_id: id, sku: id.toUpperCase(), text });
    expect(readyLines([d('a', '0'), d('b', ' '), d('c', '1,25'), d('d', 'ba')], f)).toEqual({ lines: [{ line_key: 'c', item_id: 'c', unit: 'Hộp', qty: '1.25' }], bad: ['D'] });
    expect([readStock('-1', f), readStock('1.500', f)]).toEqual([null, '1500']);
  });
});

describe('L4-MAN-XDC danh sách và tệp', () => {
  it('ô lọc số nhận cách viết Việt lẫn Anh; ô trống không gửi; chữ thừa dấu cách cắt đi', async () => {
    expect(['1.500,5', '1500.5', '2,5', '12', ' x '].map(numText)).toEqual(['1500.5', '1500.5', '2.5', '12', 'x']);
    const goi: unknown[] = [], api = issueApi(async (id, i) => { goi.push([id, i]); return { rows: [], total: 0, page: 1, pages: 1 }; });
    await api.list('CN1', { doc_code: ' XDC ', reason: ' ', total_qty: '1,5', status: 'huỷ' }, 2);
    expect(goi).toEqual([['kiot.stock-issue.list', { chi_nhanh: 'CN1', code: 'XDC', quantity: '1.5', status_text: 'huỷ', page: 2 }]]);
  });
  it('Excel lấy mọi trang của bộ lọc; phiếu lọt sang trang sau giữa chừng không bị lặp', async () => {
    const trang = [['c', 'b'], ['b', 'a']], api = issueApi(async (_id, i) => ({ total: 3, page: i.page, pages: 2, rows: trang[Number(i.page) - 1]!.map((x) => ({ issue_ref: x })) }));
    expect((await api.all(null, {})).map((x) => x.issue_ref)).toEqual(['c', 'b', 'a']);
  });
  it('dòng Excel danh sách và chi tiết; tổng số lẻ không sai số', () => {
    const r: IssueRow = { issue_ref: 'r', issue_no: 'XDC-1', reason_label: 'Xuất sử dụng', status: 'approved', status_label: 'Đã duyệt', created_at: '2026-12-01', total_items: 2, total_qty: '0.3' };
    expect(issueListSheet([r], (x) => `lúc ${x}`, t)).toEqual([['st_no', 'st_doc_code', 'st_reason', 'st_status', 'st_lines', 'st_total_qty', 'st_created'], [num('1'), 'XDC-1', 'Xuất sử dụng', 'Đã duyệt', num('2'), num('0.3'), 'lúc 2026-12-01']]);
    const d: Issue = { issue_ref: 'r', issue_no: 'XDC-1', reason_label: '', note: '', status: 'approved', status_label: '', cancel_reason: '', created_at: '', lines: [{ line_key: 'a', sku: '0012', name: 'Nước', unit: 'Hộp', unit_qty: '0.1' }, { line_key: 'b', sku: 'B', name: 'Tã', unit: 'Gói', unit_qty: '0.2' }] };
    expect(issueTotal(d)).toBe('0.3');
    expect(issueSheet(d, t).slice(1)).toEqual([[num('1'), '0012', 'Nước', num('0.1'), 'Hộp'], [num('2'), 'B', 'Tã', num('0.2'), 'Gói'], ['st_lines_total(2)', '', '', num('0.3'), '']]);
  });
  it('lý do mặc định XSD1, cửa hàng không có thì lý do đầu; vượt tồn nói đúng mã, lỗi khác theo câu chung', () => {
    expect([firstReason([{ code: 'A' }, { code: 'XSD1' }]), firstReason([{ code: 'A' }]), firstReason([])]).toEqual(['XSD1', 'A', '']);
    const ls = addLine([], NUOC, f), loi = (item_id: string) => ({ code: 'CONFLICT', message: 'câu máy chủ', details: { code: 'STOCK_INSUFFICIENT', item_id, available: '67.5', need: '1500' } });
    expect(issueError(loi('a'), ls, t, f)).toBe('st_over(0012,67,5,1.500,Hộp)');
    expect(issueError(loi('z'), ls, t, f)).toContain('err.STOCK_INSUFFICIENT');
  });
});
