// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 06:25 PM Johnny Chu - Chu Hoàng Anh] P5-MP — ô nhập mã phiếu và địa chỉ màn Thiết lập.
import { describe, expect, it } from 'vitest';
import { docCodeApi, isSettingsHash, problemOf, type DocCodeForm } from '../src/model/settings/doc-code';

const f = (x: Partial<DocCodeForm>): DocCodeForm => ({ style: 'bt', shop_code: '26001', last_sale: '', last_return: '', ...x });
describe('P5-MP mục Mã phiếu', () => {
  it('kiểm ô: mã cửa hàng 1–5 chữ số, số cuối là số nguyên; kiểu theo năm không cần gì', () => {
    expect([f({}), f({ shop_code: 'CNTEST' }), f({ shop_code: '' }), f({ last_sale: '-1' }), f({ last_return: '2,5' }), f({ style: 'kiot', shop_code: '' })].map(problemOf)).toEqual([null, 'shop_code', 'shop_code', 'last_sale', 'last_return', null]);
  });
  it('ô số để trống thì không gửi số; có nhập thì gửi dạng số', async () => {
    const sent: unknown[] = [], api = docCodeApi(async (_id, input) => { sent.push(input); return {}; });
    await api.save('CN1', f({})); await api.save('CN1', f({ style: 'htsoft', last_sale: ' 20504 ', last_return: '0' })); await api.save('CN1', f({ style: 'kiot', last_sale: '9' }));
    expect(sent).toEqual([{ branch: 'CN1', style: 'bt', shop_code: '26001' }, { branch: 'CN1', style: 'htsoft', shop_code: '26001', last_sale: 20504, last_return: 0 }, { branch: 'CN1', style: 'kiot', shop_code: '26001' }]);
  });
  it('địa chỉ màn', () => { expect(['#/thiet-lap', '#/thiet-lap/ma-phieu', '#/thiet-lap-khac'].map(isSettingsHash)).toEqual([true, true, false]); });
});
