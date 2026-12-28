// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 05:42 PM Johnny Chu - Chu Hoàng Anh] L1-HANG-LO — câu về lô vừa quét và chặn mặt hàng không được bán trước mọi lý do khác.
import { describe, expect, it } from 'vitest';
import { lotBad, lotText, type ScannedLot } from '../src/model/sale/lot';

const t = (k: string, p: Record<string, unknown> = {}) => `${k}(${Object.values(p).join('|')})`;
const lot = (x: Partial<ScannedLot>): ScannedLot => ({ lot_no: 'L1', exp_date: '2027-01-17', days_left: 20, qty: '4', ...x });
describe('L1-HANG-LO lô vừa quét', () => {
  it('nêu số lô, hạn dùng, số ngày còn lại và tồn của lô; quá hạn hoặc hết tồn lô thì cảnh báo', () => {
    const say = (x: Partial<ScannedLot>) => [lotText(lot(x), t as never, {}), lotBad(lot(x))];
    expect(say({})).toEqual(['lot_no(L1) · lot_left(17/01/2027|20) · lot_qty(4)', false]);
    expect(say({ days_left: 0 })).toEqual(['lot_no(L1) · lot_today(17/01/2027) · lot_qty(4)', false]);
    expect(say({ days_left: -1 })).toEqual(['lot_no(L1) · lot_expired(17/01/2027|1) · lot_qty(4)', true]);
    expect(say({ exp_date: null, days_left: null, qty: '0' })).toEqual(['lot_no(L1) · lot_no_exp() · lot_none()', true]);
    expect(say({ lot_no: '' })[0]).toContain('lot_no(—)');
  });
});
