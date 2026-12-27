// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer kernel
// [2026-12-28 12:14 AM Johnny Chu - Chu Hoàng Anh] L2-TRA-DUYET — trả đơn của cửa hàng khác, tình trạng từng dòng, khớp nội dung đã duyệt (open-pos react/packages/pos-core/src/returns.test.ts, open-ketoan modules/pos/tests).
import { describe, expect, it } from 'vitest';
import { conditionsOf, otherShopBlock, sameReturnLines, sameTaxCode } from '../src/index.js';

const X = { saleBranch: 'CN1', saleTaxCode: '0101243150', branch: 'CN2', taxCode: '0101243150', accepts: true };
describe('L2-TRA-DUYET nơi nhận trả', () => {
  it('cùng mã số thuế: bỏ khoảng trắng và gạch rồi so nguyên mã; thiếu một bên là không cùng; mã chi nhánh khác mã trụ sở', () => {
    expect([sameTaxCode('0101 243 150', '0101243150'), sameTaxCode('0101243150-001', '0101243150001'), sameTaxCode('0101243150-001', '0101243150'), sameTaxCode('', ''), sameTaxCode('0101243150', '')]).toEqual([true, true, false, false, false]);
  });
  it('cùng cửa hàng thì luôn nhận; khác cửa hàng thì phải cùng mã số thuế và chi nhánh nhận đơn ngoài', () => {
    expect(otherShopBlock({ ...X, branch: 'CN1', taxCode: '', saleTaxCode: '', accepts: false })).toBeNull();
    expect(otherShopBlock(X)).toBeNull();
    expect(otherShopBlock({ ...X, taxCode: '0312345678' })).toEqual({ cause: 'TAX_CODE_DIFFERENT', branches: ['CN1', 'CN2'] });
    expect(otherShopBlock({ ...X, taxCode: ' ' })).toEqual({ cause: 'TAX_CODE_MISSING', branches: ['CN2'] });
    expect(otherShopBlock({ ...X, taxCode: '', saleTaxCode: '' })).toEqual({ cause: 'TAX_CODE_MISSING', branches: ['CN1', 'CN2'] });
  });
  it('chi nhánh tắt nhận đơn ngoài: chặn trước; duyệt rồi thì bỏ qua công tắc nhưng vẫn xét mã số thuế', () => {
    expect(otherShopBlock({ ...X, accepts: false, taxCode: '' })).toEqual({ cause: 'OFF', branches: ['CN2'] });
    expect(otherShopBlock({ ...X, accepts: false, approved: true })).toBeNull();
    expect(otherShopBlock({ ...X, accepts: false, approved: true, taxCode: '0312345678' })?.cause).toBe('TAX_CODE_DIFFERENT');
  });
});

describe('L2-TRA-DUYET tình trạng và nội dung đã duyệt', () => {
  it('không ghi tình trạng là nguyên vẹn; một dòng hai tình trạng trong một phiếu thì từ chối', () => {
    expect([...conditionsOf([{ lineKey: 'a', qty: '1' }, { lineKey: 'b', qty: '1', condition: 'bad' }, { lineKey: 'b', qty: '2', condition: 'bad' }])]).toEqual([['a', 'good'], ['b', 'bad']]);
    expect(() => conditionsOf([{ lineKey: 'a', qty: '1' }, { lineKey: 'a', qty: '1', condition: 'bad' }])).toThrowError(expect.objectContaining({ code: 'RETURN_CONDITION' }));
  });
  it('khớp theo dòng, số lượng, tình trạng; thứ tự, cách tách dòng và cách viết số không tính', () => {
    const ok = [{ lineKey: 'a', qty: '2' }, { lineKey: 'b', qty: '1.5', condition: 'bad' as const }];
    expect(sameReturnLines(ok, [{ lineKey: 'b', qty: '1.5000', condition: 'bad' }, { lineKey: 'a', qty: '1', condition: 'good' }, { lineKey: 'a', qty: '1' }])).toBe(true);
    for (const sai of [[ok[0]!], [...ok, { lineKey: 'c', qty: '1' }], [{ lineKey: 'a', qty: '2' }, { lineKey: 'b', qty: '1.5' }], [{ lineKey: 'a', qty: '1' }, ok[1]!], [{ lineKey: 'x', qty: '2' }, ok[1]!]]) expect(sameReturnLines(ok, sai)).toBe(false);
  });
});
