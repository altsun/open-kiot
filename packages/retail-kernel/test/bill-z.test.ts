// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer kernel
// [2026-12-27 01:52 PM Johnny Chu - Chu Hoàng Anh] L2-Z — vector của open-pos react/src/core/zBill.test.ts và luật nhận bill Z của open-ketoan (order.ts:309-326).
import { describe, expect, it } from 'vitest';
import { assertBillZ, billZCode, giftTaxMessage, giftTaxOffenders, splitBillZ, SaleRuleError } from '../src/index.js';

const line = (sku: string, gross: string, sendTax = true, isGift = gross === '0') => ({ lineKey: sku, sku, name: `Hàng ${sku}`, unitQty: '1', isGift, gross, sendTax });
const z = (...ls: ReturnType<typeof line>[]) => [...splitBillZ(ls)];
const loi = (ls: ReturnType<typeof line>[], ...flagged: string[]) => { try { assertBillZ(ls, new Set(flagged)); return ''; } catch (e) { return e instanceof SaleRuleError ? `${e.code}${e.lineKey ? `:${e.lineKey}` : ''}` : 'lạ'; } };

describe('L2-Z tách bill Z', () => {
  it('dòng 0đ không gửi thuế sang bill Z; mã nào cũng được, không đọc chữ cuối mã; mã phiếu là mã đơn + Z', () => {
    expect(z(line('100021001', '300000'), line('11005100103', '0', false), line('100045001Z', '0', false))).toEqual(['11005100103', '100045001Z']);
    expect(z(line('100045001Z', '0', true), line('100021001', '0'))).toEqual([]);
    expect(billZCode('HD-0001')).toBe('HD-0001Z');
  });
  it('có dòng không gửi thuế mà thu tiền thì không tách dòng nào', () => {
    expect(z(line('A', '100000'), line('B', '0', false), line('C', '5000', false))).toEqual([]);
    expect(z(line('A', '100000'), line('B', '0', false), line('C', '0.01', false))).toEqual([]);
  });
  it('chỉ nhận quà 0đ vào bill Z, và phải có hàng mua có tiền; đơn không có hàng tặng Z thì không xét', () => {
    const mua = line('A', '100000');
    expect(loi([mua, line('Q', '0', false)], 'Q')).toBe('');
    expect(loi([mua, line('B', '5000', false, false)], 'B')).toBe('BILLZ_ONLY_GIFT:B');
    expect(loi([mua, line('B', '0', false, false)], 'B')).toBe('BILLZ_ONLY_GIFT:B');
    expect(loi([mua, line('B', '5000', false, true)], 'B')).toBe('BILLZ_ONLY_GIFT:B');
    expect(loi([line('Q', '0', false)])).toBe('BILLZ_NEED_MAIN');
    expect(loi([line('A', '0'), line('Q', '0', false)])).toBe('BILLZ_NEED_MAIN');
    expect(loi([line('A', '0')])).toBe('');
  });
});

describe('L2-Z quà phải là mã không gửi thuế', () => {
  it('chỉ dòng quà dùng mã còn gửi thuế, gộp số lượng theo mã', () => {
    const xs = [{ ...line('A', '0'), unitQty: '2' }, { ...line('A', '0'), lineKey: 'A2', unitQty: '1.5' }, line('Q', '0', false), line('B', '1000')];
    expect(giftTaxOffenders(xs)).toEqual([{ sku: 'A', name: 'Hàng A', qty: '3.5' }]);
    expect(giftTaxMessage(giftTaxOffenders(xs))).toMatch(/^Không ra được đơn: .*A \(Hàng A\)/);
  });
});
