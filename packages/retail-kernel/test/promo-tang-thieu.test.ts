// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer kernel
// [2026-12-28 03:35 AM Johnny Chu - Chu Hoàng Anh] L1-LY-DO-QUA — quà tặng thiếu: khi nào phải hỏi lý do, khi nào máy tự ghi
import { describe, expect, it } from 'vitest';
import { giftShortfalls, type PromoGift } from '../src/index.js';

const qua = (key: string, qty: string, entitled: string, them: Partial<PromoGift> = {}): PromoGift => ({ key, programId: 'P', sku: 'KHAN', unit: 'Cái', unitRatio: '1', qty, entitled, buySku: '', ...them });

describe('L1-LY-DO-QUA quà tặng thiếu', () => {
  it('tặng đủ thì không ghi gì; thu ngân tự hạ mà chưa có lý do thì báo thiếu, có lý do thì ghi đúng câu', () => {
    expect(giftShortfalls([qua('a', '2', '2')], {}, {})).toEqual({ rows: [], missing: [] });
    const ha = qua('a', '0', '2');
    expect(giftShortfalls([ha], { a: 0 }, { a: '  ' }).missing).toEqual([ha]);
    expect(giftShortfalls([ha], { a: 0 }, { a: ' Khách không lấy ' })).toEqual({ missing: [], rows: [{ programId: 'P', sku: 'KHAN', unit: 'Cái', entitled: '2', given: '0', reason: 'Khách không lấy' }] });
  });

  it('máy tự hạ vì hết hạn mức, tồn hay kho quà chung thì tự ghi lý do, không hỏi thu ngân', () => {
    const cau = (cut: 'limit' | 'stock' | 'pool') => { const r = giftShortfalls([qua('a', '1', '2', { cut })], {}, {}); return [r.missing.length, r.rows[0]!.reason]; };
    expect([cau('limit'), cau('stock'), cau('pool')]).toEqual([[0, 'Hết hạn mức chương trình'], [0, 'Tồn quà không đủ'], [0, 'Kho quà chung không đủ']]);
  });

  it('vừa hạ tay vừa bị cắt: hết hạn mức thì không hỏi, thiếu tồn thì vẫn hỏi; số hạ tay không dưới mức cho thì không tính là hạ', () => {
    expect(giftShortfalls([qua('a', '1', '3', { cut: 'limit' })], { a: 2 }, {}).missing).toHaveLength(0);
    expect(giftShortfalls([qua('a', '1', '3', { cut: 'stock' })], { a: 2 }, {}).missing).toHaveLength(1);
    expect(giftShortfalls([qua('a', '1', '3', { cut: 'stock' })], { a: 5 }, {}).missing).toHaveLength(0);
  });

  it('cùng chương trình, mã quà và ĐVT gộp một dòng; suất tặng đủ vẫn vào số đếm, lý do không lặp; chương trình khác hoặc ĐVT khác là dòng riêng', () => {
    const r = giftShortfalls([qua('a', '1', '1'), qua('b', '0', '1'), qua('c', '1', '2'), qua('d', '0', '1', { programId: 'P2' }), qua('e', '0', '1', { unit: 'Hộp' })], { b: 0, c: 1, d: 0, e: 0 }, { b: 'Hỏng', c: 'Hỏng', d: 'Hết', e: 'Hỏng' });
    expect(r.rows.map((x) => [x.programId, x.unit, x.entitled, x.given, x.reason])).toEqual([['P', 'Cái', '4', '2', 'Hỏng'], ['P2', 'Cái', '1', '0', 'Hết'], ['P', 'Hộp', '1', '0', 'Hỏng']]);
  });
});
