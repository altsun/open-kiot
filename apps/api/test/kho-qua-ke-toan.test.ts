// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-28 01:47 AM Johnny Chu - Chu Hoàng Anh] L4-KHO-QUA — kho nêu trên chứng từ bán và trả gửi Kế toán khi chi nhánh có kho quà. PostgreSQL và HTTP thật, đầu Kế toán giả lập.
import { randomBytes } from 'node:crypto';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { FakeKetoan } from './gia-lap/ke-toan-gia.js';
import { connect, deliveryOf, openShops, pump, q, skipWait, type Shop } from './gia-lap/cua-hang.js';

let env: Awaited<ReturnType<typeof openShops>>, fake: FakeKetoan, A: Shop, BAN = '';
let deliver: typeof import('../src/ke-toan/gui.js').deliverShop;
const KKM = 'KKM01';
beforeAll(async () => {
  (await import('@bizcity/platform/core/secrets')).useSecretsMasterKey(randomBytes(32).toString('hex'));
  env = await openShops('kiotkqs', [2_030_000 + (Date.now() % 9000)]);
  [A] = env.shops as [Shop];
  deliver = (await import('../src/ke-toan/gui.js')).deliverShop;
  fake = await new FakeKetoan().start();
  await connect(A.tenant, fake.url, 'kt_kho_qua_0000000');
  BAN = (await q<{ kho: string }>('SELECT kho FROM kiot_quay WHERE tenant_id = $1', [A.tenant]))[0]!.kho;
});
afterAll(async () => { await env?.server.close(); await fake?.stop(); });
const sent = async (ref: string) => { await pump(A.tenant); await skipWait(A.tenant); await deliver(A.tenant); await pump(A.tenant); await skipWait(A.tenant); await deliver(A.tenant);
  const d = await deliveryOf(A.tenant, ref); expect(d).toMatchObject({ status: 'posted' }); return (d!.payload as { lines: Record<string, unknown>[] }).lines; };
const donCoQua = () => A.sell('1', { lines: [{ line_key: '1', item_id: A.item, qty: '1' }, { line_key: 'qua', item_id: A.item, qty: '1', is_gift: true, manual_reason: 'Khách quen' }], payments: [{ method: 'TM', amount: '108000' }] });

it('chưa có kho quà thì chứng từ không nêu kho; có kho quà thì dòng bán nêu kho bán, dòng quà nêu kho quà; phiếu trả nêu kho quà ở dòng quà', async () => {
  const cu = await donCoQua();
  await q("INSERT INTO kiot_kho_qua (tenant_id, chi_nhanh, kho) SELECT tenant_id, chi_nhanh, $2 FROM kiot_quay WHERE tenant_id = $1", [A.tenant, KKM]);
  await q('INSERT INTO kiot_stock_balance (tenant_id, item_id, kho, qty_base) VALUES ($1, $2, $3, 10)', [A.tenant, A.item, KKM]);
  const moi = await donCoQua();
  const r = await env.req('POST', '/api/v1/kiot/tra-hang', A.key, { quay: A.quay, refund_method: 'TM', reason: 'Đổi ý', sale_no: moi.no, lines: [{ line_key: '1', qty: '1' }, { line_key: 'qua', qty: '1' }] });
  expect(r.statusCode, r.body).toBe(201);
  for (const l of await sent(cu.ref)) expect(l).not.toHaveProperty('warehouseCode'); // lập trước khi khai kho quà: giữ nguyên
  expect(await sent(moi.ref)).toMatchObject([{ lineKey: '1', warehouseCode: BAN }, { lineKey: 'qua', isGift: true, warehouseCode: KKM }]);
  const tra = await sent(r.json().data.return_id);
  expect(tra).toMatchObject([{ lineKey: '1' }, { lineKey: 'qua', isGift: true, warehouseCode: KKM }]);
  expect(tra[0]).not.toHaveProperty('warehouseCode');
});
