// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-28 06:24 PM Johnny Chu - Chu Hoàng Anh] L3-DOT-5 — open-pos@104b3075:includes/class-tgs-pos-qr-gateway.php:325 gửi lại một lần sau 60 giây; Kiot gửi lại theo hàng đợi chung tới khi ghi được
import { randomBytes } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { FakeKetoan } from './gia-lap/ke-toan-gia.js';
import { connect, deliveryOf, openShops, pump, skipWait, type Shop } from './gia-lap/cua-hang.js';

const BASE = 1_640_000 + (Date.now() % 9000) * 2;
let env: Awaited<ReturnType<typeof openShops>>, fake: FakeKetoan, A: Shop;
let deliver: typeof import('../src/ke-toan/gui.js').deliverShop;

beforeAll(async () => {
  (await import('@bizcity/platform/core/secrets')).useSecretsMasterKey(randomBytes(32).toString('hex'));
  env = await openShops('kiotqt', [BASE]);
  [A] = env.shops as [Shop];
  deliver = (await import('../src/ke-toan/gui.js')).deliverShop;
  fake = await new FakeKetoan().start();
  await connect(A.tenant, fake.url, 'kt_qt_00000000');
});
afterAll(async () => { await env?.server.close(); await fake?.stop(); }); beforeEach(() => { fake.reset(); });

const receiptOf = (ref: string) => ref.replace('kiot.sale:', 'kiot.qr_receipt:');
const round = async (n = 1, s = A) => { for (let i = 0; i < n; i++) { await pump(s.tenant); await skipWait(s.tenant); await deliver(s.tenant); } };

it('phiếu thu tiền QR gặp lỗi tạm: chờ rồi tự gửi lại, kể cả lần trước Kế toán đã ghi mà mất trả lời; chỉ một phiếu thu', async () => {
  for (const fault of ['500-truoc', 'chet-sau'] as const) {
    const s = await A.sellQr(), rc = receiptOf(s.ref);
    await round();
    await A.qrPaid(s.ref, s.waiting, 'manual');
    fake.faults = [fault];
    await pump(A.tenant); await skipWait(A.tenant);
    const at = Date.now();
    await deliver(A.tenant);
    const held = (await deliveryOf(A.tenant, rc))!;
    expect([held.status === 'posted', held.next_at.getTime() > at], fault).toEqual([false, true]);
    await round(3);
    expect([(await deliveryOf(A.tenant, rc))?.status, fake.created.get(`${rc}@1`), fake.created.get(`${s.ref}@1`)], fault).toEqual(['posted', 1, 1]);
  }
});
