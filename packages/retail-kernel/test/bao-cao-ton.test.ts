// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer kernel
// [2026-12-27 12:32 PM Johnny Chu - Chu Hoàng Anh] L4-TON — golden chép từ open-pos@104b3075 react/src/api/khoKetoan.test.ts (SL theo ĐVT bán, giá, tóm tắt phát sinh) và công thức ledger / stock_card
//   ở functions/class-tgs-pos-bctk-sales-service.php:17,224.
import { describe, expect, it } from 'vitest';
import { ledgerLine, movedSummary, moveLabel, runningStock, saleQty, stockUnitOf, viNumber, wholeDong } from '../src/index.js';

const THUNG = { unit: 'Thùng', ratio: '24' }, HOP = { unit: 'Hộp', ratio: '1' };
const s = (reason: string, period: string, before = '0', times = 1) => ({ reason, period, before, times });

describe('L4-TON sổ kho, thẻ kho, tồn theo ĐVT bán', () => {
  it('SL theo ĐVT bán: đủ thùng, lẻ, âm, chỉ ĐVT nhỏ nhất (golden open-pos)', () => {
    expect(saleQty('25', THUNG, 'Hộp').text).toBe('1 Thùng (+1 Hộp lẻ)');
    expect(saleQty('-30', THUNG, 'Hộp')).toEqual({ text: '-1 Thùng (+6 Hộp lẻ)', n: '-1', u: 'Thùng', r: '6', ru: 'Hộp', neg: true });
    expect(saleQty('48', THUNG, 'Hộp').text).toBe('2 Thùng');
    expect(saleQty('5', HOP, 'Hộp').text).toBe('5 Hộp');
    expect(saleQty('30000.5', THUNG, 'Hộp').text).toBe('1.250 Thùng (+0,5 Hộp lẻ)');
    expect(saleQty('1', { unit: 'Bao', ratio: '1.5' }, 'Kg').text).toBe('0 Bao (+1 Kg lẻ)');
  });

  it('ĐVT đọc tồn = tỉ lệ lớn nhất; giá suy từ thùng làm tròn đồng', () => {
    expect(stockUnitOf([HOP, { unit: 'Lốc', ratio: '6.000000' }, { unit: 'Thùng', ratio: '24.000000' }])).toEqual(THUNG);
    expect(stockUnitOf([HOP])).toEqual(HOP);
    expect([wholeDong('30000'), wholeDong('29166.6667'), wholeDong('10.5'), wholeDong(null)]).toEqual(['30000', '29167', '11', '0']);
    expect(viNumber('-1234567.8')).toBe('-1.234.567,8');
  });

  it('mỗi lý do vào đúng cột; huỷ đơn, hoàn chuyển trừ ngược cột đã ghi; tồn đầu + các cột = tồn cuối', () => {
    const l = ledgerLine([s('opening', '0', '100', 0), s('sale', '-7', '-3', 2), s('sale_void', '2'), s('sale_return', '1'), s('transfer_out', '-10'), s('transfer_return', '4'), s('transfer_in', '6'),
      s('transfer_unreceive', '-1'), s('adjust', '-2.5'), s('ly_do_la', '9')]);
    expect(l).toEqual({ ton_dau: '97', nhap: '0', nhap_lai: '1', nhap_nb: '5', xuat_nb: '6', xuat_ban: '5', xuat_tra: '0', xuat_dc: '0', dc_signed: '-2.5', khac: '9', ton_cuoi: '98.5', times: 10 });
    expect(97 + 1 + 5 - 6 - 5 - 2.5 + 9).toBe(98.5);
  });

  it('tóm tắt phát sinh: chỉ cột khác 0; ghi rồi bù trừ hết vẫn báo đã qua tay', () => {
    expect(movedSummary(ledgerLine([s('sale', '-3', '10'), s('transfer_in', '5')]))).toBe('Nhập NB 5 · Xuất bán 3');
    expect(movedSummary(ledgerLine([s('sale_return', '2')]))).toBe('Khách trả 2');
    expect(movedSummary(ledgerLine([s('transfer_out', '-3'), s('transfer_return', '3')]))).toBe('2 lần ghi, bù trừ về 0');
  });

  it('thẻ kho: nhập, xuất tách cột, tồn luỹ kế nối từ tồn đầu', () => {
    const c = runningStock('50', [{ qty: '-3' }, { qty: '0.5' }]);
    expect(c).toEqual({ closing: '47.5', rows: [{ qty: '-3', nhap: '0', xuat: '3', ton_luy_ke: '47' }, { qty: '0.5', nhap: '0.5', xuat: '0', ton_luy_ke: '47.5' }] });
    expect([moveLabel('sale'), moveLabel('sale_return'), moveLabel('transfer_out'), moveLabel('la')]).toEqual(['Xuất bán', 'Nhập lại (hoàn)', 'Xuất chuyển kho', 'Khác']);
  });
});
