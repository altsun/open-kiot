// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-28 07:05 PM Johnny Chu - Chu Hoàng Anh] L4-TON-Z — phần có hoá đơn và phần Z ở cột tồn; tình trạng ở mục cài đặt; câu báo thu ngân.
import { describe, expect, it } from 'vitest';
import type { CartLine, CartState } from '../src/model/sale/cart';
import { cashierError } from '../src/model/sale/errors';
import { sellableInvoiced, zUnits, type InvoicedStock } from '../src/model/sale/invoiced-stock';
import { ruleState, type InvoicedRule } from '../src/model/settings/invoiced-rule';

const units = [{ unit: 'Hộp', ratio: '1' }, { unit: 'Lốc', ratio: '4' }] as CartLine['units'];
const line = (qty: string, x: Partial<CartLine> = {}): CartLine => ({ key: 'a', itemId: 'S', sku: 'S', name: 'Sữa', unit: 'Hộp', units, qty, available: '10', ...x });
const state = (...tabs: CartLine[][]): CartState => ({ v: 1, activeId: 't0', tabs: tabs.map((lines, i) => ({ id: `t${i}`, no: i + 1, lines, touchedAt: 0 })) });
const inv = (invoiced: string, z = '6'): InvoicedStock => ({ item_id: 'S', invoiced, z, at: '' });
const see = (s: CartState, i: InvoicedStock | undefined, k = 0) => { const x = sellableInvoiced(s, 't0', s.tabs[0]!.lines[k]!, i); return [x.qty, x.over]; };

describe('L4-TON-Z', () => {
  it('phần Z quy về ĐVT của dòng, làm tròn xuống; hết hoặc âm thì 0', () => {
    expect([['Hộp', '6'], ['Lốc', '6'], ['Lốc', '3'], ['Lốc', '8.5'], ['Hộp', '0'], ['Hộp', '-2'], ['Hộp', '1.9']].map(([unit, z]) => zUnits(line('1', { unit: unit! }), z!))).toEqual(['6', '1', '0', '2', '0', '0', '1']);
  });
  it('tồn của dòng bán là phần có hoá đơn, âm thì 0; nhiều hơn tồn quầy thì theo tồn quầy; chưa có số thì như cũ', () => {
    expect(see(state([line('4')]), inv('4'))).toEqual(['4', false]);
    expect(see(state([line('5')]), inv('4'))).toEqual(['4', true]);
    expect(see(state([line('1')]), inv('-3'))).toEqual(['0', true]);
    expect(see(state([line('11')]), inv('20'))).toEqual(['10', true]);
    expect(see(state([line('5')]), undefined)).toEqual(['10', false]);
    expect(see(state([line('1', { unit: 'Lốc' })]), inv('7'))).toEqual(['1', false]);
  });
  it('hoá đơn khác đang giữ thì trừ; quà không ăn vào phần có hoá đơn nhưng vẫn tính vào tồn quầy', () => {
    const gift = (qty: string) => line(qty, { key: 'q', gift: true });
    expect(see(state([line('3')], [line('2')]), inv('4'))).toEqual(['2', true]);
    expect(see(state([line('4'), gift('6')]), inv('4'))).toEqual(['4', false]);
    expect(see(state([line('4'), gift('7')]), inv('4'))).toEqual(['4', true]);
    expect(see(state([line('4'), gift('1')]), inv('4'), 1)).toEqual(['10', false]);
  });
  it('mục cài đặt nói đúng tình trạng của chi nhánh', () => {
    const r = (x: Partial<InvoicedRule>): InvoicedRule => ({ chi_nhanh: 'CN1', enabled: true, connected: true, asked_at: '2026-12-28T10:00:00Z', fresh: true, items: 1, unsure: 0, issue: '', ...x });
    expect([r({ enabled: false }), r({ connected: false }), r({ issue: 'thiếu quyền' }), r({ asked_at: null, fresh: false }), r({}), r({ fresh: false })].map(ruleState)).toEqual(['tz_off', 'tz_unlinked', 'tz_issue', 'tz_waiting', 'tz_fresh', 'tz_stale']);
  });
  it('bị chặn: câu báo nêu mặt hàng, số cần và số có hoá đơn', () => {
    const t = ((k: string, p?: object) => `${k}${JSON.stringify(p ?? {})}`) as never;
    const e = cashierError(Object.assign(new Error('x'), { code: 'CONFLICT', status: 409, details: { code: 'INVOICED_STOCK_SHORT', items: [{ item_id: 'S', sku: 'S', need: '6', available: '4', z: '6' }] } }), [line('6')], t, { locale: 'vi-VN' } as never);
    expect(e.title).toMatch(/^err.INVOICED_STOCK_SHORT/); expect(e.title).toMatch(/Sữa/); expect(e.title).toMatch(/"4\\?".*"6\\?"/);
  });
});
