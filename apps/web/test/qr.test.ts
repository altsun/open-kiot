// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer web
// [2026-12-27 12:35 PM Johnny Chu - Chu Hoàng Anh] L1-QR — phần chuyển khoản chờ tiền về: hạn mã, khoá xác nhận, nội dung gửi, cột nợ, bill.
import { describe, expect, it } from 'vitest';
import { splitWaiting } from '@open-kiot/retail-kernel';
import { activeTab, addItem, emptyCart } from '../src/model/sale/cart';
import { newAttempt } from '../src/model/sale/attempt';
import { buildBill, type BillSource } from '../src/model/print/bill';
import { confirmKey, isWaiting, mmss, secondsLeft, unpaidOf } from '../src/model/sale/qr';

let n = 0;
const env = { now: 0, id: () => `id${++n}` };
const tab = activeTab(addItem(emptyCart(env), { item_id: 'ta', sku: 'TA', barcodes: [], name: 'Tã', tax_code: 'R10', qty_available: '9', units: [{ unit: 'Gói', ratio: '1', price_gross: '215000' }] }, env));

describe('L1-QR chờ chuyển khoản', () => {
  it('đếm ngược tới hạn mã, hết hạn thì 0', () => {
    const at = '2026-12-27T05:00:00.000Z', t = Date.parse(at);
    expect([secondsLeft(at, t - 299_500), secondsLeft(at, t), secondsLeft(at, t + 9000)]).toEqual([300, 0, 0]);
    expect([mmss(300), mmss(61), mmss(0)]).toEqual(['5:00', '1:01', '0:00']);
  });
  it('có phần QR thì gửi qr_wait; phần còn lại vẫn là tiền đã thu theo luật máy chủ', () => {
    const parts = [{ method: 'TM', amount: '100000' }, { method: 'QR', amount: '115000' }];
    const body = newAttempt('Q1', tab, parts, '215000', env).body;
    expect(body.qr_wait).toBe(true);
    expect(splitWaiting(body.payments, '215000')).toMatchObject({ paidTotal: '100000', waiting: '115000', paymentStatus: 'partially_paid' });
    expect(newAttempt('Q1', tab, [{ method: 'CK', amount: '215000' }], '215000', env).body).not.toHaveProperty('qr_wait');
  });
  it('khoá xác nhận gắn với đơn, bấm lại vẫn là một khoá; cột nợ gồm ghi nợ và QR chưa về', () => {
    expect(confirmKey('kiot.sale:01ABC')).toBe('qr-confirm-01ABC');
    expect(unpaidOf({ debt: '10000.5', qr_waiting: '115000' })).toBe('125000.5');
  });
  it('bill đơn chờ ghi phần chờ chuyển khoản, đơn huỷ ghi rõ đã huỷ', () => {
    const o = { sale_no: 'HD1', business_date: '2026-12-27', lines: [], totals: { before_tax: '0', tax: '0', total: '215000' }, paid_total: '100000', debt: '0', offset: '0', change: '0',
      sale_status: 'awaiting_payment', qr: { amount: '115000', status: 'waiting', expires_at: '', paid_at: null, source: '', payment_ref: '' }, payments: [{ method: 'TM', amount: '100000', tendered: null }] } as unknown as BillSource;
    expect(isWaiting(o)).toBe(true);
    expect(buildBill(o, { store: 'A' }).payment).toContainEqual({ label: 'Chờ chuyển khoản QR', value: '115.000' });
    expect(buildBill({ ...o, sale_status: 'voided' }, { store: 'A' }).title).toContain('ĐÃ HUỶ');
  });
});
