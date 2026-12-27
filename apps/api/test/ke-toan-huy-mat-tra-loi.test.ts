// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 02:12 PM Johnny Chu - Chu Hoàng Anh] P4-2B — báo huỷ đã tới Kế toán mà Kiot chưa nhận được trả lời: không được còn báo posted, và phải tự về đúng.
//   Đầu kia huỷ ngay khi nhận (open-ketoan@e387cf7f4:packages/kernel/src/modules/documents/document.service.ts:380-396). PostgreSQL và HTTP thật, đầu Kế toán GIẢ; thứ tự dựng bằng holdNext, không bằng đồng hồ.
import { randomBytes } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { FakeKetoan } from './gia-lap/ke-toan-gia.js';
import { connect, deliveryOf, openShops, pump, q, skipWait, type Shop } from './gia-lap/cua-hang.js';

let env: Awaited<ReturnType<typeof openShops>>, fake: FakeKetoan, A: Shop;
let deliver: typeof import('../src/ke-toan/gui.js').deliverShop;

beforeAll(async () => {
  (await import('@bizcity/platform/core/secrets')).useSecretsMasterKey(randomBytes(32).toString('hex'));
  env = await openShops('kioth', [1_700_000 + (Date.now() % 9000)]);
  [A] = env.shops as [Shop];
  deliver = (await import('../src/ke-toan/gui.js')).deliverShop;
  fake = await new FakeKetoan().start();
  await connect(A.tenant, fake.url, 'kt_huy_00000000');
});
afterAll(async () => { await env?.server.close(); await fake?.stop(); }); beforeEach(() => { fake.reset(); });

const round = async (n = 1) => { for (let i = 0; i < n; i++) { await pump(A.tenant); await skipWait(A.tenant); await deliver(A.tenant); } };
/** Hàng đợi và bản sao trên đơn. */
const seen = async (ref: string) => [(await deliveryOf(A.tenant, ref))?.status, (await q<{ s: string }>('SELECT accounting_status AS s FROM kiot_sale WHERE doc_ref = $1', [ref]))[0]?.s];
/** Đơn chờ tiền đã ghi sổ ở Kế toán, vừa bị huỷ ở quầy, việc báo huỷ đã đến hạn. */
async function voided(): Promise<string> {
  const { ref } = await A.sellQr();
  await round();
  expect(await seen(ref)).toEqual(['posted', 'posted']);
  await A.voidSale(ref);
  await pump(A.tenant); await skipWait(A.tenant);
  expect(await seen(ref)).toEqual(['posted', 'pending']); // sổ còn ghi, nhưng trên đơn không hiện như đơn đã ghi sổ bình thường
  return ref;
}

describe('P4-2B báo huỷ mất trả lời (đầu Kế toán giả)', () => {
  it.each([['huỷ ngay', false, 'cancelled'], ['chờ duyệt huỷ', true, 'pending']] as const)('lời báo huỷ còn đang đi, Kế toán đã ghi nhận (%s): Kiot không còn báo posted', async (_n, approval, there) => {
    fake.approval = approval;
    const ref = await voided();
    const reply = fake.holdNext('cancel');
    const flying = deliver(A.tenant); await reply.arrived;
    expect(fake.docs.get(ref)?.status).toBe(there);
    expect(await seen(ref)).toEqual(['unknown_timeout', 'unknown_timeout']);
    reply.release(); await flying;
    expect(await seen(ref)).toEqual([there, there]);
  });

  it('mất trả lời: ghi là chưa rõ, vẫn giữ việc huỷ; mạng thông thì tự về đã huỷ, không cần người', async () => {
    const ref = await voided();
    fake.cancelFaults = ['chet-sau', 'chet-truoc', '500-truoc'];
    for (let i = 0; i < 3; i++) {
      await round();
      expect(await deliveryOf(A.tenant, ref)).toMatchObject({ status: 'unknown_timeout', next_step: 'cancel', settled_at: null });
      expect(await seen(ref)).toEqual(['unknown_timeout', 'unknown_timeout']);
    }
    await round(2);
    expect(await seen(ref)).toEqual(['cancelled', 'cancelled']);
    expect(await deliveryOf(A.tenant, ref)).toMatchObject({ next_step: 'none', sent_count: 1 });
  });

  it('worker chết khi đang báo huỷ: worker khác làm tiếp, trả lời muộn của worker cũ không ghi đè', async () => {
    const ref = await voided();
    const reply = fake.holdNext('cancel');
    const dead = deliver(A.tenant); await reply.arrived;
    await q(`UPDATE kiot_accounting_delivery SET lease_until = now() - interval '1 second' WHERE tenant_id = $1 AND doc_ref = $2`, [A.tenant, ref]);
    await round(2);
    expect(await seen(ref)).toEqual(['cancelled', 'cancelled']);
    reply.release();
    expect((await dead).lost).toBe(1);
    expect(await seen(ref)).toEqual(['cancelled', 'cancelled']);
  });

  it('dòng đã lỡ sai từ trước: migration đưa về chưa rõ, rồi hàng đợi tự hỏi lại; dòng posted đúng thì không đụng', async () => {
    const [{ ref }, { ref: fresh }, { ref: good }] = [await A.sellQr(), await A.sellQr(), await A.sell()];
    await round();
    for (const x of [ref, fresh]) await A.voidSale(x);
    await pump(A.tenant);
    // đúng dạng bản cũ để lại: Kế toán đã huỷ, Kiot còn posted kèm lỗi mạng
    fake.docs.get(ref)!.status = 'cancelled';
    await q(`UPDATE kiot_accounting_delivery SET attempts = 2, code = 'NETWORK' WHERE tenant_id = $1 AND doc_ref = $2`, [A.tenant, ref]);
    await q(`UPDATE kiot_sale SET accounting_status = 'posted' WHERE tenant_id = $1 AND doc_ref = $2`, [A.tenant, ref]);
    const fix = await readFile(new URL('../../../db/migrations/0231_kiot_huy_chua_ro.sql', import.meta.url), 'utf8');
    for (let i = 0; i < 2; i++) await q(fix);
    expect([await seen(ref), await seen(fresh), await seen(good)]).toEqual([['unknown_timeout', 'unknown_timeout'], ['posted', 'pending'], ['posted', 'posted']]);
    await round(2);
    expect([await seen(ref), await seen(fresh)]).toEqual([['cancelled', 'cancelled'], ['cancelled', 'cancelled']]);
  });
});
