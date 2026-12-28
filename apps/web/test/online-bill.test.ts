// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// [2026-12-28 10:11 AM Johnny Chu - Chu Hoàng Anh] L2-ONLINE-BAN — đơn online đổ vào giỏ: không đè hoá đơn đang có hàng, không mở hai lần, đủ 10 hoá đơn thì thôi; chốt đơn mang mã đơn online.
import { describe, expect, it } from 'vitest';
import type { OnlineOrder } from '../src/model/online/api';
import { openOnline, sellable } from '../src/model/online/bill';
import { onlineFill } from '../src/model/online/fill';
import { onlineBillHash, onlineBillOf } from '../src/model/route';
import { newAttempt } from '../src/model/sale/attempt';
import { MAX_TABS, activeTab, addItem, addTab, emptyCart, putAttempt, type CartState, type FoundItem } from '../src/model/sale/cart';

let n = 0;
const env = { now: 5, id: () => `id${++n}` };
const item = (id: string, units = [{ unit: 'Lon', ratio: '1', price_gross: '100000' }]): FoundItem => ({ item_id: id, sku: id, barcodes: [], name: `Hàng ${id}`, tax_code: 'R08', qty_available: '9', units });
const line = (id: string | null, unit = 'Lon', qty = '2.0000') => ({ sku: id ?? 'LA', name: '', unit, qty, price: '1', item_id: id });
const o = { id: '7', code: 'OL1', source: 'FB', customer_name: 'Lan', phone: '0900000001', address: '', note: 'x'.repeat(1200), ship_fee: '30000.00', payment_notice: null, lines: [line('A'), line('B', 'Thùng'), line(null)] } as unknown as OnlineOrder;
const SRC = [{ code: 'FACEBOOK_CT', name: 'Facebook CT', kind: 'online' }], A = item('A'), B = item('B'), who = { name: 'Lan', phone: '0900000001' };
const fill = onlineFill(o, SRC)!;
const mo = (s: CartState, x = fill) => openOnline(s, 'OL1', x, who, [A, B], env);

describe('L2-ONLINE-BAN', () => {
  it('hoá đơn trống thì dùng luôn: đủ hàng, khách, kênh, tiền ship đồng nguyên, ghi chú vừa hạn; đơn vị lạ về đơn vị bán', () => {
    const start = emptyCart(env), t = activeTab(mo(start)!);
    expect(t.id).toBe(start.activeId);
    expect(t.lines.map((l) => [l.itemId, l.unit, l.qty, l.available])).toEqual([['A', 'Lon', '2', '9'], ['B', 'Lon', '2', '9']]);
    expect(t).toMatchObject({ customer: who, source: 'FACEBOOK_CT', ship: '30000', online: { id: '7', code: 'OL1', missing: ['LA'], notice: null } });
    expect(t.note).toHaveLength(1000);
    expect(activeTab(mo(emptyCart(env), { ...fill, ship: '0.00' })!)).not.toHaveProperty('ship');
  });
  it('đang có hàng, có khách hoặc đang chờ xác nhận: mở hoá đơn mới, hoá đơn cũ giữ nguyên', () => {
    const s = addItem(emptyCart(env), A, env), t = activeTab(s);
    const busy = [s, { ...s, tabs: [{ ...t, lines: [], customer: who }] }, putAttempt({ ...s, tabs: [{ ...t, lines: [] }] }, t.id, newAttempt('Q', t, [], '0', env)), { ...s, tabs: [{ ...t, lines: [], online: { id: '8', code: 'OL8', missing: [], notice: null } }] }, { ...s, tabs: [{ ...t, lines: [], exchange: { part: { sale_no: 'S', lines: [], reason: '' }, credit: '1' } }] }];
    for (const c of busy) { const r = mo(c)!; expect(r.tabs).toHaveLength(2); expect(r.tabs[0]).toBe(c.tabs[0]); expect(activeTab(r).online?.id).toBe('7'); }
  });
  it('bấm lại thì về hoá đơn đã mở, giữ phần thu ngân vừa sửa; đơn khác thì hoá đơn khác', () => {
    const s = addItem(mo(emptyCart(env))!, A, env), away = addTab(s, env), back = mo(away)!;
    expect([back.tabs.length, back.activeId, activeTab(back).lines[0]!.qty]).toEqual([2, s.activeId, '3']);
    expect(mo(s, { ...fill, online_id: '8' })!.tabs).toHaveLength(2);
  });
  it('đủ 10 hoá đơn: không đổ; hoá đơn đang mở còn trống thì vẫn dùng được', () => {
    let s = addItem(emptyCart(env), A, env);
    while (s.tabs.length < MAX_TABS) s = addTab(s, env);
    expect(activeTab(mo(s)!).online?.id).toBe('7');
    expect(mo(addItem(s, A, env))).toBeNull();
  });
  it('mặt hàng vừa ngừng bán thành mã bị bỏ; không còn hàng nào thì không lập', () => {
    expect(sellable(o, fill, [A])).toMatchObject({ lines: [{ item_id: 'A' }], missing: ['LA', 'B'] });
    expect(sellable(o, fill, [])).toBeNull();
  });
  it('chốt đơn mang mã đơn online; hoá đơn thường không mang; địa chỉ đọc lại đúng mã', () => {
    const t = activeTab(mo(emptyCart(env))!);
    expect(newAttempt('Q', t, [], '0', env).body.online_id).toBe('7');
    expect(newAttempt('Q', activeTab(emptyCart(env)), [], '0', env).body).not.toHaveProperty('online_id');
    expect([onlineBillOf(onlineBillHash('7')), onlineBillOf('#/ban-hang'), onlineBillOf('#/don-online?don-online=7')]).toEqual(['7', null, null]);
  });
});
