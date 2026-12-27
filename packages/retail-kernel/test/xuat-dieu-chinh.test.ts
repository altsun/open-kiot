// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer kernel
// [2026-12-27 02:16 PM Johnny Chu - Chu Hoàng Anh] L4-XUAT-DC — kỳ vọng chép tay từ open-pos@104b3075 class-tgs-pos-ajax-adjustment-export.php (danh sách lý do, resolve_unit_ratio).
import { describe, expect, it } from 'vitest';
import { EXPORT_REASONS, exportReasonLabel, ledgerLine, movedSummary, moveLabel, reasonsMatching, toBaseQty } from '../src/index.js';

const U = [{ unit: 'Chai', ratio: '1' }, { unit: 'Thùng', ratio: '24.000000' }, { unit: 'Gói', ratio: '0.333333' }];
describe('L4-XUAT-DC phiếu xuất điều chỉnh', () => {
  it('đủ 19 lý do của OpenPOS, đúng thứ tự, mã giữ nguyên hoa thường và dấu chấm', () => {
    expect(EXPORT_REASONS.map(([c]) => c).join(' ')).toBe('XSD1 XSD2 XMKT1 CPMAR XTA XTA1.2 XTA1.4 XTA2 XTA3 XTA_64113 XTA_64118 XTA_642 XDT_641 XDT_642 XHH01 XHH02 XHH03 XKK XDC');
    expect([exportReasonLabel('XHH03'), exportReasonLabel('la')]).toEqual(['Huỷ hàng cận date', 'la']);
  });
  it('lọc lý do theo tên hoặc mã, không dấu, không phân biệt hoa thường', () => {
    expect([reasonsMatching('huy hang'), reasonsMatching(' ĐÀO TẠO '), reasonsMatching('xsd'), reasonsMatching('dieu chinh'), reasonsMatching('không có')]).toEqual([['XHH01', 'XHH03'], ['XDT_641', 'XDT_642'], ['XSD1', 'XSD2'], ['XDC'], []]);
  });
  it('quy về ĐVT nhỏ nhất: tỉ lệ từ danh mục; ĐVT lạ, số 0, lẻ quá 4 số ⇒ báo chứ không làm tròn', () => {
    expect([toBaseQty('2', 'Thùng', U), toBaseQty('1.5', undefined, U), toBaseQty('0.5', 'Thùng', U)]).toEqual([{ ok: true, qtyBase: '48', ratio: '24' }, { ok: true, qtyBase: '1.5', ratio: '1' }, { ok: true, qtyBase: '12', ratio: '24' }]);
    expect([toBaseQty('1', 'Lốc', U), toBaseQty('0', 'Chai', U), toBaseQty('1', 'Gói', U)]).toEqual([{ ok: false, code: 'UNIT_UNKNOWN' }, { ok: false, code: 'QTY_INVALID' }, { ok: false, code: 'QTY_INVALID' }]);
  });
  it('sổ kho: phiếu vào cột Xuất ĐC, huỷ phiếu trừ lại đúng cột đó, không lẫn với kiểm kê', () => {
    const s = (reason: string, period: string) => ({ reason, period, before: '10', times: 1 });
    const l = ledgerLine([s('adjust_out', '-3'), s('adjust', '-1')]);
    expect([l.xuat_dc, l.dc_signed, l.ton_dau, l.ton_cuoi]).toEqual(['3', '-1', '20', '16']); expect(movedSummary(l)).toBe('Xuất ĐC 3 · ĐC ± -1');
    expect([ledgerLine([s('adjust_out', '0')]).xuat_dc, moveLabel('adjust_out')]).toEqual(['0', 'Xuất điều chỉnh']);
  });
});
