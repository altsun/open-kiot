// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 06:53 PM Johnny Chu - Chu Hoàng Anh] L4-MAN-NKCK — model nhật ký và báo cáo chuyển kho. Câu và thứ tự cột theo open-pos@104b3075:react/src/features/khoChuyen/khoChuyen.ts.
import { describe, expect, it } from 'vitest';
import type { ShellT } from '@bizcity/web-shell/i18n-core';
import { stockMoveOf, stockMoveTabHash, stockMoveTabOf } from '../src/model/route';
import { diffValues, logMatches, reportSheet, type TransferReport } from '../src/model/stock/transfer-log';

const t = ((k: string) => k) as ShellT, row = (direction: 'in' | 'out', tone: string) => ({ direction, tone });
describe('nhật ký và báo cáo chuyển kho', () => {
  it('lọc nhật ký: theo chiều; cần chú ý là tông đỏ và vàng', () => {
    const all = [row('in', 'red'), row('out', 'amber'), row('out', 'green'), row('in', 'blue')];
    expect((['all', 'out', 'in', 'alert'] as const).map((f) => all.filter((r) => logMatches(r, f)).length)).toEqual([4, 2, 2, 2]);
  });
  it('trước → sau: dòng thêm chưa có số trước, dòng bỏ về 0, chữ trống hiện là trống, số theo kiểu Việt', () => {
    const d = (k: string, from: string, to: string) => diffValues({ k, sku: '', from, to }, t, {});
    expect(d('add', '', '3')).toEqual(['—', '3']); expect(d('remove', '2.5', '')).toEqual(['2,5', 'nk_removed']); expect(d('qty', '1000', '2')).toEqual(['1.000', '2']); expect(d('note', '', 'gấp')).toEqual(['nk_blank', 'gấp']);
  });
  it('Excel: đủ 15 cột, số giữ dạng số, dòng tổng ở cuối', () => {
    const d: TransferReport = { from: '', to: '', total: 1, page: 1, pages: 1, totals: { lines: 1, qty: '1.5', amount: '150000' }, rows: [{ transfer_ref: 'r', transfer_no: 'CK1', request_no: null, doc_date: '2026-12-27', direction: 'in', partner_branch: 'CN1', partner_kho: 'K1', item_id: 'i', sku: '00X', name: 'Hàng', unit: 'Lon', qty_base: '1.5', price: '100000', amount: '150000', lot_no: 'L1', exp_date: '2027-01-02', doc_note: 'a', note: 'b', status: 'shipped', status_label: 'Chờ nhận', tone: 'warning' }] };
    const s = reportSheet(d, (x) => x, t);
    expect(s.map((r) => r.length)).toEqual([15, 15, 15]);
    expect(s[1]).toEqual([{ n: '1' }, '2026-12-27', 'CK1', 'bc_way_in', 'CN1 (K1)', '00X', 'Hàng', 'Lon', { n: '1.5' }, { n: '100000' }, { n: '150000' }, '—', 'L1 / 2027-01-02', 'a · b', 'Chờ nhận']);
    expect([s[2]![0], s[2]![8], s[2]![10]]).toEqual([{ n: '1' }, { n: '1.5' }, { n: '150000' }]);
    expect(reportSheet({ ...d, rows: [{ ...d.rows[0]!, lot_no: 'L1', exp_date: null, doc_note: '', note: '' }] }, (x) => x, t)[1]!.slice(12, 14)).toEqual(['L1', '—']);
  });
  it('địa chỉ ba tab; địa chỉ mở phiếu vẫn thuộc tab các lần chuyển', () => {
    expect((['', 'nhat-ky', 'bao-cao'] as const).map((x) => stockMoveTabOf(stockMoveTabHash(x)))).toEqual(['', 'nhat-ky', 'bao-cao']);
    expect(stockMoveTabOf('#/chuyen-kho?phieu=x')).toBe(''); expect(stockMoveOf('#/chuyen-kho/nhat-ky')).toBeNull(); expect(stockMoveTabOf('#/chuyen-kho/khac')).toBe('');
  });
});
