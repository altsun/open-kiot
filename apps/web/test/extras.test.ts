// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 04:01 PM Johnny Chu - Chu Hoàng Anh] L1-BAN2 — ghi chú tổng, nguồn bán: giới hạn chữ, hoá đơn đang chờ thì không đổi được, nguồn đang hiện, vào đúng nội dung gửi; Tiền hàng và Chiết khấu.
import { describe, expect, it } from 'vitest';
import { newAttempt } from '../src/model/sale/attempt';
import { activeTab, emptyCart, putAttempt, resetTab } from '../src/model/sale/cart';
import { goodsAndDiscount, NOTE_MAX, setNote, setSource, sourceOf } from '../src/model/sale/extras';
import { buildBill, type BillSource } from '../src/model/print/bill';

let k = 0;
const env = { now: 1, id: () => `id${++k}` }, cash = [{ method: 'TM', amount: '1000' }];
const body = (s: ReturnType<typeof emptyCart>, source?: string) => newAttempt('Q1', activeTab(s), cash, '1000', env, undefined, undefined, source).body;

describe('L1-BAN2 ghi chú và nguồn bán', () => {
  const s0 = emptyCart(env), id = s0.activeId;
  it('ghi chú cắt ở 1000 ký tự, gửi kèm đơn đã bỏ khoảng trắng thừa; để trống thì không gửi', () => {
    expect(activeTab(setNote(s0, id, 'x'.repeat(1005), env)).note).toHaveLength(NOTE_MAX);
    expect(body(setNote(s0, id, '  giao sau 5h \n', env)).note).toBe('giao sau 5h');
    expect(body(setNote(s0, id, '   ', env))).not.toHaveProperty('note');
  });
  it('hoá đơn đang chờ xác nhận giữ nguyên ghi chú và nguồn; bán xong thì hoá đơn mới trống', () => {
    const s1 = setSource(setNote(s0, id, 'a', env), id, 'ZALO', env), busy = putAttempt(s1, id, newAttempt('Q1', activeTab(s1), cash, '1000', env));
    expect(activeTab(setSource(setNote(busy, id, 'b', env), id, 'KHAC', env))).toMatchObject({ note: 'a', source: 'ZALO' });
    const done = activeTab(resetTab(busy, id, env));
    expect([done.note, done.source]).toEqual([undefined, undefined]);
  });
  it('nguồn đang hiện: đã chọn và còn dùng, không thì dòng đầu; gửi đúng nguồn đang hiện', () => {
    const list = [{ code: 'GAN_SHOP', name: 'Gần shop', active: true }, { code: 'ZALO', name: 'Zalo', active: true }];
    expect([sourceOf(list, undefined), sourceOf(list, 'ZALO'), sourceOf(list, 'DA_NGUNG'), sourceOf([], 'ZALO')]).toEqual(['GAN_SHOP', 'ZALO', 'GAN_SHOP', undefined]);
    expect(body(s0, 'ZALO').source).toBe('ZALO');
    expect(body(s0)).not.toHaveProperty('source');
  });
});

it('L1-BAN2 Tiền hàng là trước giảm, Chiết khấu là tổng giảm các dòng; dòng quà không cộng tiền', () => {
  expect(goodsAndDiscount([{ gross: '100000', discount_gross: '5000' }, { gross: '430000', discount_gross: '0' }, { gross: '0', discount_gross: '0' }])).toEqual({ goods: '535000', discount: '5000' });
  expect(goodsAndDiscount([])).toEqual({ goods: '0', discount: '0' });
});

it('L1-BAN2 bill in ghi chú khi có, không có thì không để dòng trống', () => {
  const o = { sale_no: 'HD1', business_date: '2026-12-27', lines: [], payments: [], totals: { before_tax: '0', tax: '0', total: '0' }, debt: '0', offset: '0', change: '0', qr: null, sale_status: 'confirmed' } as unknown as BillSource;
  expect(buildBill({ ...o, note: 'giao sau 5h' }, { store: 'S' }).meta).toContainEqual({ label: 'Ghi chú', value: 'giao sau 5h' });
  expect(buildBill({ ...o, note: '' }, { store: 'S' }).meta.map((x) => x.label)).toEqual(['Số HĐ', 'Ngày']);
});
