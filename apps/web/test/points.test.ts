// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 06:37 PM Johnny Chu - Chu Hoàng Anh] L1-DIEM — phần thưởng đổi điểm trên hoá đơn: chọn, bỏ, đổi khách, gửi kèm đơn; điểm còn lại; số điểm hiện đúng.
import { describe, expect, it } from 'vitest';
import { activeTab, addItem, emptyCart, putAttempt, type FoundItem } from '../src/model/sale/cart';
import { newAttempt } from '../src/model/sale/attempt';
import { setCustomer } from '../src/model/sale/customer';
import { enough, leftAfter, redeemFields, showPoints, toggleRedeem, type RedeemChoice } from '../src/model/sale/points';

let n = 0;
const env = { now: 1000, id: () => `id${++n}` };
const TA: FoundItem = { item_id: 'ta', sku: 'TA', barcodes: [], name: 'Tã', tax_code: 'R10', qty_available: '50', units: [{ unit: 'Gói', ratio: '1', price_gross: '215000' }] };
const HOA = { code: 'KH1', name: 'Hoa', phone: '0900000111' };
const start = () => setCustomer(addItem(emptyCart(env), TA, env), HOA);
const quaOf = (points: number): RedeemChoice => ({ key: 'DOI.COC', kind: 'gift', name: 'Cốc', points, can_redeem: true, sku: 'COC', item_name: 'Cốc', qty: 1 });

describe('L1-DIEM điểm thành viên ở màn bán', () => {
  it('chọn rồi bỏ quà; đơn gửi đúng quà đang chọn, theo thứ tự chọn', () => {
    const id = start().activeId, s = toggleRedeem(toggleRedeem(start(), id, 'x'), id, 'x');
    expect(activeTab(s).redeem).toBeUndefined();
    const b = start(), two = toggleRedeem(toggleRedeem(b, b.activeId, 'DOI.COC'), b.activeId, 'PV.V20');
    expect(newAttempt('Q1', activeTab(two), [{ method: 'TM', amount: '215000' }], '215000', env).body).toMatchObject({ redeem: ['DOI.COC', 'PV.V20'], partner_code: 'KH1' });
    expect(newAttempt('Q1', activeTab(toggleRedeem(toggleRedeem(two, b.activeId, 'DOI.COC'), b.activeId, 'PV.V20')), [], '0', env).body).not.toHaveProperty('redeem');
  });
  it('điểm thuộc về khách: đổi khách hay bỏ khách thì bỏ quà đã chọn; sửa tên cùng khách thì giữ', () => {
    const b = start(), s = toggleRedeem(b, b.activeId, 'DOI.COC');
    expect(activeTab(setCustomer(s, { ...HOA, name: 'Chị Hoa' })).redeem).toEqual(['DOI.COC']);
    expect(activeTab(setCustomer(s, { code: 'KH2', name: 'Lan', phone: '0900000222' })).redeem).toBeUndefined();
    expect(activeTab(setCustomer(s, undefined)).redeem).toBeUndefined();
  });
  it('chưa chọn khách hoặc hoá đơn đang chờ xác nhận thì không chọn quà được', () => {
    const none = addItem(emptyCart(env), TA, env);
    expect(toggleRedeem(none, none.activeId, 'DOI.COC')).toBe(none);
    expect(redeemFields({ redeem: ['DOI.COC'] })).toEqual({});
    const b = start(), locked = putAttempt(b, b.activeId, newAttempt('Q1', activeTab(b), [], '215000', env));
    expect(toggleRedeem(locked, b.activeId, 'DOI.COC')).toBe(locked);
  });
  it('điểm còn lại trừ đúng phần lẻ và không xuống dưới 0; đủ điểm tính tới 2 số lẻ', () => {
    expect(leftAfter('4114.5', [quaOf(100), quaOf(14)])).toBe('4000.5');
    expect(leftAfter('50', [quaOf(100)])).toBe('0');
    expect([enough(100, '100'), enough(100, '99.99')]).toEqual([true, false]);
  });
  it('số điểm hiện tối đa 2 số lẻ, không làm tròn lên', () => {
    expect([showPoints('4114.5'), showPoints(1250), showPoints('0.10')]).toEqual(['4.114,5', '1.250', '0,1']);
    expect(showPoints('4114.5', { locale: 'en' })).toBe('4,114.5');
  });
});
