// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 04:17 PM Johnny Chu - Chu Hoàng Anh] L1-QUAY — báo mã vừa đổi giá; xoá giỏ đổi mã hoá đơn.
import { describe, expect, it } from 'vitest';
import { newAttempt } from '../src/model/sale/attempt';
import { activeTab, addItem, emptyCart, putAttempt, resetTab, setUnit, type FoundItem } from '../src/model/sale/cart';
import { addGift } from '../src/model/sale/manual';
import { seePrices } from '../src/model/sale/reprice';

let n = 0;
const env = { now: 1, id: () => `id${++n}` };
const SUA: FoundItem = { item_id: 'sua', sku: 'SUA', barcodes: [], name: 'Sữa', tax_code: 'R08', qty_available: '50', units: [{ unit: 'Hộp', ratio: '1', price_gross: '7000' }, { unit: 'Lốc', ratio: '4', price_gross: '27000' }] };

describe('L1-QUAY báo mã đổi giá', () => {
  const s0 = addItem(emptyCart(env), SUA, env), id = s0.activeId, k = activeTab(s0).lines[0]!.key;
  const q = (unit: string, price: string, key = k) => [{ line_key: key, unit, unit_price_gross: price }];
  it('lần đầu thấy giá thì không báo; cùng giá thì giỏ giữ nguyên; giá khác thì báo đúng mã một lần', () => {
    const a = seePrices(s0, id, q('Hộp', '7000'));
    expect(a.repriced).toEqual([]);
    expect(seePrices(a.state, id, q('Hộp', '7000'))).toEqual({ state: a.state, repriced: [] });
    const b = seePrices(a.state, id, q('Hộp', '7500'));
    expect(b.repriced).toEqual(['SUA']);
    expect(seePrices(b.state, id, q('Hộp', '7500')).repriced).toEqual([]);
  });
  it('đổi ĐVT, dòng quà, hoá đơn đang chờ xác nhận: không báo', () => {
    const a = seePrices(s0, id, q('Hộp', '7000')).state;
    expect(seePrices(setUnit(a, k, 'Lốc', env), id, q('Lốc', '27000')).repriced).toEqual([]);
    const g = addGift(a, SUA, { unit: 'Hộp', qty: '1', reason: 'mẫu thử' }, env), gk = activeTab(g).lines[1]!.key;
    expect(seePrices(g, id, q('Hộp', '1', gk))).toEqual({ state: g, repriced: [] });
    const busy = putAttempt(a, id, newAttempt('Q1', activeTab(a), [], '7000', env));
    expect(seePrices(busy, id, q('Hộp', '7500'))).toEqual({ state: busy, repriced: [] });
  });
  it('xoá giỏ: hoá đơn trống với mã mới, giữ số hiển thị, không còn dấu vết của đơn cũ', () => {
    const t = activeTab(resetTab(s0, id, env));
    expect(t.id).not.toBe(id);
    expect([t.no, t.lines, t.attempt, t.customer]).toEqual([1, [], undefined, undefined]);
  });
});
