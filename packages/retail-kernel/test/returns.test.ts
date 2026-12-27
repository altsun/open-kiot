// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// [2026-12-27 10:36 AM Johnny Chu - Chu Hoàng Anh] POS-TR — vector phiếu trả hàng (cùng open-ketoan computeReturn, open-pos POS-RULE-116/117/120/122).
import { describe, expect, it } from 'vitest';
import { computeReturn, daysSince, returnDeadline, returnableLines, ReturnRuleError, type SoldLine, type ReturnedSoFar } from '../src/index.js';

const L: SoldLine = { lineKey: '1', itemId: 'I1', qty: '3', gross: '108000.00', net: '100000.00', tax: '8000.00', taxRate: '8', isGift: false };
const base = { reason: 'Khách đổi ý', businessDate: '2026-12-20', today: '2026-12-21', days: 3, approved: false };
const code = (f: () => unknown) => { try { f(); } catch (e) { return e instanceof ReturnRuleError ? e.code : String(e); } return 'NONE'; };

describe('POS-TR tiền hoàn từng phần (luật A + tách thuế)', () => {
  it('trả 1 + 1 + 1 của dòng 108.000 (8%): tiền hoàn 36.000 mỗi lần, lần nốt nhận chưa thuế còn lại, cộng lại đúng dòng', () => {
    let done = new Map<string, ReturnedSoFar>();
    const got: [string, string, string][] = [];
    for (let i = 0; i < 3; i++) {
      const r = computeReturn({ ...base, lines: [L], done, request: [{ lineKey: '1', qty: '1' }] });
      const x = r.lines[0]!;
      got.push([x.refund, x.net, x.tax]);
      const d = done.get('1') ?? { qty: '0', refund: '0', net: '0' };
      done = new Map([['1', { qty: String(Number(d.qty) + 1), refund: String(Number(d.refund) + Number(x.refund)), net: String(Number(d.net) + Number(x.net)) }]]);
    }
    expect(got).toEqual([['36000', '33333', '2667'], ['36000', '33333', '2667'], ['36000', '33334', '2666']]);
    expect(done.get('1')).toEqual({ qty: '3', refund: '108000', net: '100000' });
  });
  it('dòng 100đ bán 3 (KCT): 33 · 33 · 34; KCT thì chưa thuế = tiền hoàn', () => {
    const k: SoldLine = { ...L, gross: '100', net: '100', tax: '0', taxRate: '0' };
    const one = computeReturn({ ...base, lines: [k], done: new Map(), request: [{ lineKey: '1', qty: '1' }] });
    expect(one).toMatchObject({ refund: '33', net: '33', tax: '0' });
    const last = computeReturn({ ...base, lines: [k], done: new Map([['1', { qty: '2', refund: '66', net: '66' }]]), request: [{ lineKey: '1', qty: '1' }] });
    expect(last.refund).toBe('34');
  });
  it('số lẻ: bán 0,3 đã trả 0,1 ⇒ còn 0,2', () => {
    const d: SoldLine = { ...L, qty: '0.3' };
    expect(returnableLines([d], new Map([['1', { qty: '0.1', refund: '36000', net: '33333' }]]))[0]!.returnableQty).toBe('0.2');
  });
});

describe('POS-TR luật chặn', () => {
  it('trả vượt số còn trả được, dòng không có, SL 0 ⇒ RETURN_QTY', () => {
    expect(code(() => computeReturn({ ...base, lines: [L], done: new Map([['1', { qty: '2', refund: '72000', net: '66666' }]]), request: [{ lineKey: '1', qty: '2' }] }))).toBe('RETURN_QTY');
    expect(code(() => computeReturn({ ...base, lines: [L], done: new Map(), request: [{ lineKey: '9', qty: '1' }] }))).toBe('RETURN_QTY');
    expect(code(() => computeReturn({ ...base, lines: [L], done: new Map(), request: [{ lineKey: '1', qty: '0' }] }))).toBe('RETURN_QTY');
  });
  it('thiếu lý do ⇒ RETURN_REASON; không chọn dòng ⇒ RETURN_EMPTY', () => {
    expect(code(() => computeReturn({ ...base, reason: '  ', lines: [L], done: new Map(), request: [{ lineKey: '1', qty: '1' }] }))).toBe('RETURN_REASON');
    expect(code(() => computeReturn({ ...base, lines: [L], done: new Map(), request: [] }))).toBe('RETURN_EMPTY');
  });
  it('hạn trả theo ngày lịch: bán 20/12, hạn 3 ngày ⇒ hạn cuối 23/12; ngày 24 quá hạn trừ khi đã duyệt', () => {
    expect(returnDeadline('2026-12-20', 3)).toBe('2026-12-23');
    expect(daysSince('2026-12-20', '2026-12-23')).toBe(3);
    expect(computeReturn({ ...base, today: '2026-12-23', lines: [L], done: new Map(), request: [{ lineKey: '1', qty: '1' }] }).late).toBe(false);
    expect(code(() => computeReturn({ ...base, today: '2026-12-24', lines: [L], done: new Map(), request: [{ lineKey: '1', qty: '1' }] }))).toBe('RETURN_EXPIRED');
    const ok = computeReturn({ ...base, today: '2026-12-24', approved: true, lines: [L], done: new Map(), request: [{ lineKey: '1', qty: '1' }] });
    expect(ok).toMatchObject({ late: true, deadline: '2026-12-23' });
  });
  it('quà tay: còn giữ hàng mua thì giữ quà; trả hết hàng mua mà không trả quà ⇒ RETURN_GIFT_REQUIRED', () => {
    const G: SoldLine = { lineKey: 'g', itemId: 'I2', qty: '1', gross: '0', net: '0', tax: '0', taxRate: '8', isGift: true };
    expect(computeReturn({ ...base, lines: [L, G], done: new Map(), request: [{ lineKey: '1', qty: '2' }] }).lines).toHaveLength(1);
    expect(code(() => computeReturn({ ...base, lines: [L, G], done: new Map(), request: [{ lineKey: '1', qty: '3' }] }))).toBe('RETURN_GIFT_REQUIRED');
    const all = computeReturn({ ...base, lines: [L, G], done: new Map(), request: [{ lineKey: '1', qty: '3' }, { lineKey: 'g', qty: '1' }] });
    expect(all).toMatchObject({ refund: '108000', net: '100000', tax: '8000' });
  });
});
