// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-31 05:22 PM Johnny Chu - Chu Hoàng Anh] KT-NGUON — `extra.retail` trên đơn bán, phiếu trả (bizcity_retail_source@1 §4). PostgreSQL và HTTP thật, đầu Kế toán GIẢ.
import { randomBytes } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { documentHash } from '../src/ke-toan/so.js';
import { FakeKetoan } from './gia-lap/ke-toan-gia.js';
import { connect, deliveries, deliveryOf, openShops, pump, q, skipWait, type Shop } from './gia-lap/cua-hang.js';

const BASE = 2_500_000 + (Date.now() % 9000) * 2;
let env: Awaited<ReturnType<typeof openShops>>, fake: FakeKetoan, A: Shop;
let deliver: typeof import('../src/ke-toan/gui.js').deliverShop;
beforeAll(async () => {
  (await import('@bizcity/platform/core/secrets')).useSecretsMasterKey(randomBytes(32).toString('hex'));
  env = await openShops('kiotnc', [BASE]);
  [A] = env.shops as [Shop];
  deliver = (await import('../src/ke-toan/gui.js')).deliverShop;
  fake = await new FakeKetoan().start();
  await connect(A.tenant, fake.url, 'kt_nc_000000000');
});
afterAll(async () => { await env?.server.close(); await fake?.stop(); });
const sync = async (n = 2) => { for (let i = 0; i < n; i++) { await pump(A.tenant); await skipWait(A.tenant); await deliver(A.tenant); } };
const post = async (path: string, body: object, key = A.key) => { const r = await env.req('POST', `/api/v1/kiot${path}`, key, body); expect(r.statusCode, r.body).toBeLessThan(300); return r.json().data; };
const retail = async (ref: string) => ((await deliveryOf(A.tenant, ref))?.payload as { extra?: { retail?: Record<string, any> } }).extra?.retail;
const versions = async (ref: string) => (await deliveries(A.tenant)).filter((d) => d.doc_ref === ref).map((d) => [d.version, d.status]);

describe('KT-NGUON quầy, ca, thu ngân, kênh gửi sang Kế toán', () => {
  it('bán trước khi mở ca, trong ca và sau khi chốt: đúng ca hoặc null; phiếu trả theo ca lúc trả, kênh theo đơn gốc', async () => {
    const before = await A.sell();
    const first = await post('/ca/mo', { quay: A.quay, opening_cash: '0' });
    const inside = await A.sell();
    await post('/ca/chot', { ca_id: first.ca_id, counted_cash: '108000' });
    const after = await A.sell();
    const second = await post('/ca/mo', { quay: A.quay, opening_cash: '500000' });
    const ret = await A.giveBack(inside.no, '1');
    await sync();
    const at = (await q<{ t: Date }>('SELECT created_at AS t FROM kiot_sale WHERE tenant_id = $1 AND doc_ref = $2', [A.tenant, inside.ref]))[0]!.t;
    const got = await retail(inside.ref);
    expect(got).toEqual({ v: 1, counter: { code: A.quay, name: 'Quầy' }, shift: `kiot.shift:${first.ca_id}`, cashier: { code: `user:${A.key}`, name: 'quản lý' }, channel: { code: 'GAN_SHOP', name: 'Gần shop' }, soldAt: got!.soldAt, origin: null });
    expect(got!.soldAt).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\+07:00$/);
    expect(Date.parse(got!.soldAt)).toBe(Math.floor(at.getTime() / 1000) * 1000);
    expect([(await retail(before.ref))!.shift, (await retail(after.ref))!.shift]).toEqual([null, null]);
    expect(await retail(ret)).toMatchObject({ shift: `kiot.shift:${second.ca_id}`, counter: { code: A.quay }, channel: { code: 'GAN_SHOP' } });
    await post('/ca/chot', { ca_id: second.ca_id, counted_cash: '392000' });
  });

  // [2026-12-31 10:22 PM Johnny Chu - Chu Hoàng Anh] KT-NGUON — đơn lập lúc mất mạng (BAN-MAT-MANG-v1) lưu created_at = giờ lập, created_by = người lập; ca phải là ca lúc lập, không phải lúc gửi bù
  it('đơn gửi bù sau khi ca đã chốt: về đúng ca và giờ lúc lập đơn', async () => {
    const c = await post('/ca/mo', { quay: A.quay, opening_cash: '0' });
    await post('/ca/chot', { ca_id: c.ca_id, counted_cash: '0' });
    const s = await A.sell();
    await q('UPDATE kiot_sale SET created_at = (SELECT closed_at FROM kiot_ca WHERE id = $3::bigint) WHERE tenant_id = $1 AND doc_ref = $2', [A.tenant, s.ref, c.ca_id]);
    await sync();
    expect((await retail(s.ref))!.shift).toBe(`kiot.shift:${c.ca_id}`);
  });

  it('không gửi tên, số điện thoại của khách; phiếu lệch két giữ nguyên khuôn cũ', async () => {
    const c = await post('/ca/mo', { quay: A.quay, opening_cash: '0' });
    const s = await A.sell('1', { customer: { name: 'Khách Thử', phone: '0900000001' } });
    expect(s.status).toBe(201);
    await post('/ca/chot', { ca_id: c.ca_id, counted_cash: '100000' });
    await sync();
    expect(JSON.stringify(await retail(s.ref))).not.toMatch(/Khách Thử|0900000001/);
    expect((await deliveryOf(A.tenant, `kiot.shift_cash:${c.ca_id}`))?.payload).not.toHaveProperty('extra');
  });

  it('đơn đã gửi từ bản Kiot cũ chưa có khối này, rồi quầy đổi tên: gửi lại đúng bản cũ, không sinh phiên bản mới', async () => {
    const s = await A.sell();
    await sync();
    const d = (await deliveryOf(A.tenant, s.ref))!, { extra: _e, ...old } = d.payload as Record<string, unknown>;
    expect(documentHash(d.payload)).toBe(documentHash(old));
    expect(documentHash({ ...old, extra: { zLines: ['1'] } })).not.toBe(documentHash(old));
    await q("UPDATE kiot_quay SET name = 'Tên mới' WHERE tenant_id = $1", [A.tenant]);
    const { contentChanged } = await import('../src/ke-toan/ban-ke-tiep.js');
    const { db } = await import('@bizcity/platform/db/client');
    const { withRequestContext } = await import('@bizcity/platform/core/request-context');
    const again = await withRequestContext({ requestId: 'kt-nc', correlationId: 'kt-nc', tenantId: A.tenant }, () => db.transaction().execute((tx) => contentChanged(tx as never, A.tenant, s.ref)));
    expect(again).toBe('unchanged');
    await sync();
    expect(await versions(s.ref)).toEqual([[1, 'posted']]);
    expect(fake.created.get(`${s.ref}@1`)).toBe(1);
  });
});
