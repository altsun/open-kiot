// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer kernel
// [2026-12-27 02:18 PM Johnny Chu - Chu Hoàng Anh] L2-TQ — vector của open-pos react/packages/pos-core/src/returns.test.ts:18-90 (quà theo chương trình, quà tay).
import { describe, expect, it } from 'vitest';
import { requiredGiftReturns, type ProgramGift, type ReturnableLine } from '../src/index.js';

const line = (lineKey: string, itemId: string, sold: string, returned = '0', gift?: ProgramGift | 'tay', unitRatio = '1'): ReturnableLine => ({ lineKey, itemId, isGift: gift !== undefined, soldQty: sold, returnedQty: returned,
  returnableQty: String(Number(sold) - Number(returned)), lineTotal: '0', refundedAmount: '0', unitRatio, ...(gift && gift !== 'tay' ? { gift } : {}) });
const can = (lines: ReturnableLine[], ask: Record<string, number> = {}) => Object.fromEntries([...requiredGiftReturns(lines, new Map(Object.entries(ask).map(([k, v]) => [k, BigInt(v * 10_000)])))].map(([k, v]) => [k, Number(v) / 10_000]));
const KM: ProgramGift = { programId: 'P', mainItems: ['A'] };

describe('L2-TQ quà theo chương trình', () => {
  const lines = [line('a', 'A', '4'), line('b', 'B', '2', '0', KM), line('c', 'C', '1')];
  it('mua 2 tặng 1, đã mua 4: giữ 3 còn 1 suất, giữ 2 còn 1 suất, trả hết thì trả hết quà; hàng ngoài chương trình không đòi quà', () => {
    expect([can(lines, { a: 1 }), can(lines, { a: 2 }), can(lines, { a: 4 }), can(lines, { a: 3 })]).toEqual([{ b: 1 }, { b: 1 }, { b: 2 }, { b: 2 }]);
    expect([can(lines), can(lines, { c: 1 })]).toEqual([{}, {}]);
  });
  it('đã xin trả đủ quà thì không đòi thêm; lần trước đã trả thì chỉ đòi phần còn vượt', () => {
    expect(can(lines, { a: 1, b: 1 })).toEqual({});
    expect(can(lines, { a: 4, b: 1 })).toEqual({ b: 2 });
    expect(can([line('a', 'A', '4', '1'), line('b', 'B', '2', '1', KM)], { a: 2 })).toEqual({ b: 1 });
    expect(can([line('a', 'A', '4', '1'), line('b', 'B', '2', '1', KM)], { a: 1 })).toEqual({}); // giữ 2 còn đúng 1 suất, quà đang giữ là 1
  });
  it('chương trình không kể mặt hàng: tính theo mọi hàng mua của đơn', () => {
    const all = { programId: 'P', mainItems: [] };
    expect(can([line('a', 'A', '2'), line('c', 'C', '1'), line('b', 'B', '1', '0', all)], { c: 1 })).toEqual({ b: 1 });
  });
  it('hai dòng quà một chương trình: phần vượt dồn dòng đầu; hai chương trình tính riêng; quà tay đi riêng', () => {
    expect(can([line('a', 'A', '4'), line('b1', 'B', '1', '0', KM), line('b2', 'D', '1', '0', KM)], { a: 2 })).toEqual({ b1: 1 });
    const hai = [line('a', 'A', '2'), line('c', 'C', '2'), line('p', 'B', '1', '0', KM), line('q', 'B', '1', '0', { programId: 'P2', mainItems: ['C'] }), line('t', 'D', '3', '0', 'tay')];
    expect([can(hai, { a: 2 }), can(hai, { c: 1 }), can(hai, { a: 2, c: 2 })]).toEqual([{ p: 1 }, { q: 1 }, { p: 1, q: 1, t: 3 }]);
  });
  it('bán lẫn hộp 10 và gói lẻ: tỉ lệ tính theo ĐVT gốc', () => {
    const lan = [line('h', 'A', '1', '0', undefined, '10'), line('g', 'A', '10'), line('b', 'B', '2', '0', KM)];
    expect([can(lan, { h: 1 }), can(lan, { g: 1 }), can(lan, { h: 1, g: 1 })]).toEqual([{ b: 1 }, { b: 1 }, { b: 2 }]);
  });
});
