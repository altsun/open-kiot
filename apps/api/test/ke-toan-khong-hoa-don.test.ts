// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 02:58 PM Johnny Chu - Chu Hoàng Anh] P4-3Z — dòng không lên hoá đơn từ màn bán tới cửa nạp Kế toán: bán, trả, chuyển sang bill Z trước khi gửi. PostgreSQL và HTTP thật, đầu Kế toán GIẢ.
import { randomBytes } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { FakeKetoan } from './gia-lap/ke-toan-gia.js';
import { connect, deliveryOf, openShops, pump, q, skipWait, type Shop } from './gia-lap/cua-hang.js';

let env: Awaited<ReturnType<typeof openShops>>, fake: FakeKetoan, A: Shop;
let deliver: typeof import('../src/ke-toan/gui.js').deliverShop;
beforeAll(async () => {
  (await import('@bizcity/platform/core/secrets')).useSecretsMasterKey(randomBytes(32).toString('hex'));
  env = await openShops('kiotz', [1_720_000 + (Date.now() % 9000)]);
  [A] = env.shops as [Shop];
  deliver = (await import('../src/ke-toan/gui.js')).deliverShop;
  fake = await new FakeKetoan().start();
  await connect(A.tenant, fake.url, 'kt_khong_hd_000000');
});
afterAll(async () => { await env?.server.close(); await fake?.stop(); });

const taxable = (on: boolean) => q('UPDATE kiot_hang_ban SET gui_thue = $2 WHERE tenant_id = $1', [A.tenant, on]);
const sync = async () => { await pump(A.tenant); await skipWait(A.tenant); await deliver(A.tenant); };
const sent = async (ref: string) => { const d = await deliveryOf(A.tenant, ref); expect(d).toMatchObject({ status: 'posted' }); return d!.payload as Record<string, unknown>; };
const GIFT = { lines: [] as object[], payments: [{ method: 'TM', amount: '108000' }] };

describe('dòng không lên hoá đơn sang Kế toán', () => {
  it('bán có tiền mã không gửi thuế rồi trả: doanh thu gồm cả thuế, thuế 0 ở cả hai chứng từ; khai lại mã sau đó không đổi đơn cũ', async () => {
    await taxable(false);
    const s = await A.sell('2');
    await taxable(true);
    const ret = await A.giveBack(s.no, '1');
    await sync(); await sync();
    expect(await sent(s.ref)).toMatchObject({ extra: { zLines: ['1'] }, totals: { beforeTax: 216000, tax: 0, total: 216000 }, lines: [{ amountBeforeTax: 216000, taxAmount: 0, unitPrice: 108000, discount: 0, taxCode: 'R08' }], payments: [{ amount: 216000 }] });
    expect(await sent(ret)).toMatchObject({ extra: { zLines: ['1'] }, totals: { beforeTax: 108000, tax: 0, total: 108000 }, payments: [{ amount: 108000 }] });
    const normal = await A.sell();
    await sync();
    const doc = await sent(normal.ref);
    expect(doc).toMatchObject({ totals: { beforeTax: 100000, tax: 8000, total: 108000 } });
    expect(doc).not.toHaveProperty('extra.zLines');
  });
  it('quà 0đ chuyển sang bill Z trước khi đơn được gửi: bản đầu tiên đã có mã dòng, vẫn đủ dòng và là quà', async () => {
    const lines = [{ line_key: '1', item_id: A.item, qty: '1' }, { line_key: 'qua', item_id: A.item, qty: '1', is_gift: true, manual_reason: 'Khách quen' }];
    const s = await A.sell('1', { ...GIFT, lines });
    const z = await env.req('POST', `/api/v1/kiot/ban-hang/${s.ref}/dong/qua/bill-z`, A.key, {});
    expect(z.statusCode, z.body).toBeLessThan(300);
    await sync();
    expect(await sent(s.ref)).toMatchObject({ version: 1, extra: { zLines: ['qua'] }, totals: { beforeTax: 100000, tax: 8000, total: 108000 }, lines: [{ lineKey: '1' }, { lineKey: 'qua', isGift: true, amountBeforeTax: 0 }] });
  });
});
