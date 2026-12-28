// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 05:13 PM Johnny Chu - Chu Hoàng Anh] L1-TIEN-SHIP — tiền ship khách trả của hoá đơn: khi nào thu, đọc ô nhập, gửi kèm đơn, phần phải thu ngay.
import { describe, expect, it } from 'vitest';
import { newAttempt } from '../src/model/sale/attempt';
import { activeTab, emptyCart, putAttempt, resetTab } from '../src/model/sale/cart';
import { readShip, setShip, shipOf, shipShort } from '../src/model/sale/ship';

let k = 0;
const env = { now: 1, id: () => `id${++k}` }, s0 = emptyCart(env), id = s0.activeId, ship = setShip(s0, id, '30000', env);

describe('L1-TIEN-SHIP tiền ship ở giỏ', () => {
  it('chỉ thu khi cửa hàng bật và không phải đổi hàng; xoá ô thì không thu; bán xong hoá đơn mới trống', () => {
    const t = activeTab(ship);
    expect([shipOf(t, true), shipOf(t, false)]).toEqual(['30000', '0']);
    expect(shipOf({ ...t, exchange: { part: { sale_no: 'B1', lines: [], reason: '' }, credit: '1000' } }, true)).toBe('0');
    expect(activeTab(setShip(ship, id, '0', env))).not.toHaveProperty('ship');
    expect(activeTab(resetTab(ship, id, env))).not.toHaveProperty('ship');
  });
  it('ô nhập chỉ lấy chữ số, trần 100.000.000; hoá đơn đang chờ xác nhận thì không đổi được', () => {
    expect(['30.000', '', 'abc', '-5', '999999999999'].map(readShip)).toEqual(['30000', '0', '0', '5', '100000000']);
    const busy = putAttempt(ship, id, newAttempt('Q1', activeTab(ship), [], '30000', env));
    expect(activeTab(setShip(busy, id, '1', env)).ship).toBe('30000');
  });
  it('gửi kèm đơn: khách trả gồm ship, tổng đơn không gồm ship, kể cả khi voucher hãng trả một phần', () => {
    const parts = [{ method: 'TM', amount: '65000' }], send = (...x: unknown[]) => newAttempt('Q1', activeTab(ship), parts, '65000', env, undefined, undefined, undefined, ...(x as [])).body;
    expect(send(undefined, '30000')).toMatchObject({ payments: parts, ship_collect: '30000', expected_total: '35000' });
    expect(send({ codes: ['A'], paid: '10000' }, '30000')).toMatchObject({ ship_collect: '30000', expected_total: '45000' });
    expect(send()).not.toHaveProperty('ship_collect');
    expect(send()).toMatchObject({ expected_total: '65000' });
  });
  it('ship phải thu ngay: tiền mặt, chuyển khoản, thẻ tính được; voucher và QR chờ thì không', () => {
    const p = (method: string, amount: string) => ({ method, amount });
    expect([shipShort([p('TM', '20000'), p('POS', '10000')], '30000'), shipShort([p('QR', '65000')], '30000'), shipShort([p('VOUCHER', '50000'), p('CK', '15000')], '30000'), shipShort([], '0')]).toEqual(['0', '30000', '15000', '0']);
  });
});
