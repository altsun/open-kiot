// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 03:12 PM Johnny Chu - Chu Hoàng Anh] L1-DOI — hoá đơn đổi hàng: mở hoá đơn riêng, tiền khách trả = tổng − hàng trả, nội dung gửi đi.
import { describe, expect, it } from 'vitest';
import { settleExchange } from '@open-kiot/retail-kernel';
import { saleApi } from '../src/model/sale/api';
import { newAttempt } from '../src/model/sale/attempt';
import { MAX_TABS, activeTab, addTab, emptyCart, putAttempt, type CartTab } from '../src/model/sale/cart';
import { dropExchange, dueOf, fullTotal, startExchange, tooLow, type Exchange } from '../src/model/sale/exchange';
import { saleError } from '../src/model/returns/errors';
import { cashParts } from '../src/model/sale/split';

let n = 0;
const env = { now: 1000, id: () => `id${++n}` };
const x: Exchange = { credit: '35000', part: { sale_no: 'HD-1', lines: [{ line_key: 'a', qty: '1' }], reason: 'đổi loại' }, customer: { code: 'KH1', name: 'Cô Ba', phone: '0900000111' } };
const line = { key: 'd1', itemId: '9', sku: 'TA', name: 'Tã', unit: 'Gói', units: [], qty: '1', available: '10' };

describe('L1-DOI hoá đơn đổi', () => {
  it('mở hoá đơn mới mang phần hoàn và khách của đơn gốc, hoá đơn đang bán dở giữ nguyên; đủ 10 hoá đơn thì không đụng gì', () => {
    const s = emptyCart(env), next = startExchange(s, x, env);
    expect(next.tabs).toHaveLength(2);
    expect(next.tabs[0]).toEqual(s.tabs[0]);
    expect(activeTab(next)).toMatchObject({ no: 2, exchange: x, customer: x.customer });
    let full = s;
    while (full.tabs.length < MAX_TABS) full = addTab(full, env);
    expect(startExchange(full, x, env)).toBe(full);
  });
  it('bỏ phần hoàn thì thành hoá đơn thường; đang chờ xác nhận thì không bỏ được', () => {
    const s = startExchange(emptyCart(env), x, env), id = s.activeId;
    expect(activeTab(dropExchange(s, id)).exchange).toBeUndefined();
    const busy = putAttempt(s, id, newAttempt('Q1', activeTab(s), [], '0', env));
    expect(dropExchange(busy, id)).toBe(busy);
  });
  it('khách trả phần chênh; thấp hơn hàng trả thì chưa bán được, đúng như máy chủ', () => {
    expect([dueOf('215000', x), dueOf('35000', x), dueOf('215000', undefined), fullTotal('180000', x), fullTotal('5', undefined)]).toEqual(['180000', '0', '215000', '215000', '5']);
    expect([tooLow('34999', x), tooLow('35000', x), tooLow('0', undefined)]).toEqual([true, false, false]);
    expect(() => settleExchange('34999', '35000', [])).toThrow(expect.objectContaining({ code: 'EXCHANGE_LOWER' }));
    expect(() => settleExchange('35000', '35000', [])).not.toThrow();
  });
});

describe('L1-DOI nội dung gửi', () => {
  const tab: CartTab = { id: 't', no: 2, lines: [line], touchedAt: 0, exchange: x, ...(x.customer ? { customer: x.customer } : {}) };
  it('phiếu hoàn và đơn mới đi cùng một lần, cùng khoá; tổng đơn là tổng đủ, tiền thu chỉ là phần chênh; khách để máy chủ lấy từ đơn gốc', async () => {
    const a = newAttempt('Q1', tab, cashParts('180000', '200000'), '180000', { now: 0, id: () => 'khoa' });
    const calls: unknown[] = [];
    const call = (async (id: string, input: unknown, o: { key?: string }) => { calls.push([id, input, o.key]); return { return: { return_no: 'TH-1', total: '35000' }, sale: { sale_no: 'HD-2' } }; }) as never;
    const r = await saleApi(call).exchange(a.exchange!, a.body, a.key);
    expect(calls).toEqual([['kiot.exchange.create', { quay: 'Q1', return: x.part, order: { lines: [{ line_key: 'd1', item_id: '9', unit: 'Gói', qty: '1' }], payments: [{ method: 'TM', amount: '180000', tendered: '200000' }], expected_total: '215000' } }, 'khoa']]);
    expect(r).toMatchObject({ sale_no: 'HD-2', exchange_return: { return_no: 'TH-1', total: '35000' } });
  });
  it('đổi ngang giá thì không có dòng thu', () => { expect(cashParts('0', '0')).toEqual([]); });
});

// [2026-12-28 06:12 PM Johnny Chu - Chu Hoàng Anh] L3-DOI-DUYET
it('đổi theo yêu cầu đã duyệt: mã yêu cầu và tình trạng đi nguyên vào phần hoàn; phần hoàn bị từ chối thì nêu lý do kèm lối làm lại', async () => {
  const part = { ...x.part, lines: [{ line_key: 'a', qty: '1', condition: 'bad' as const }], approval_id: '7' }, sent: unknown[] = [];
  const tab = activeTab(startExchange(emptyCart(env), { ...x, part, goods: [{ name: 'Tã', unit: 'Gói', qty: '1', condition: 'bad' }] }, env)), a = newAttempt('Q1', tab, [], '0', env);
  await saleApi((async (_id: string, body: unknown) => { sent.push(body); return { return: { return_no: 'TH', total: '35000' }, sale: {} }; }) as never).exchange(a.exchange!, a.body, 'k');
  expect(sent[0]).toMatchObject({ return: part });
  const t = ((k: string) => k) as never, err = { code: 'CONFLICT', details: { code: 'RETURN_REQUEST_STATE', status: 'used' } };
  expect(saleError(err, tab, t)).toMatchObject({ title: 'err.RETURN_REQUEST_STATE.used', hint: 'exchange_redo' });
  expect(saleError(err, { lines: [] }, t).hint).toBeUndefined();
});
