// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 11:43 AM Johnny Chu - Chu Hoàng Anh] P4-2 — giao chứng từ sang Kế toán: PostgreSQL thật, HTTP thật, đầu kia GIẢ (gia-lap/ke-toan-gia.ts).
//   Kế toán tắt vẫn bán 201; gửi lặp cùng một bản; hai worker; phiếu trả chờ đơn gốc.
import { randomBytes } from 'node:crypto';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { FakeKetoan, type Fault } from './gia-lap/ke-toan-gia.js';
import { connect, deliveries, deliveryOf, openShops, pump, q, skipWait, type Shop } from './gia-lap/cua-hang.js';

const KEY = `kt_bi_mat_${randomBytes(12).toString('hex')}`;
const BASE = 1_200_000 + (Date.now() % 9000);
let env: Awaited<ReturnType<typeof openShops>>;
let fake: FakeKetoan;
let A: Shop;
let deliver: typeof import('../src/ke-toan/gui.js').deliverShop;
let Adapter: typeof import('../src/ke-toan/http.js').KetoanApiAdapter;

beforeAll(async () => {
  (await import('@bizcity/platform/core/secrets')).useSecretsMasterKey(randomBytes(32).toString('hex'));
  env = await openShops('kiotg', [BASE]);
  [A] = env.shops as [Shop];
  deliver = (await import('../src/ke-toan/gui.js')).deliverShop;
  Adapter = (await import('../src/ke-toan/http.js')).KetoanApiAdapter;
  fake = await new FakeKetoan().start();
});
afterAll(async () => { await env?.server.close(); await fake?.stop(); });
beforeEach(async () => { fake.reset(); });
afterEach(() => { vi.restoreAllMocks(); });

const quick = (t: string, timeoutMs = 150) => deliver(t, (c) => new Adapter({ ...c, timeoutMs }));
const saleStatus = async (ref: string) => (await q<{ accounting_status: string }>('SELECT accounting_status FROM kiot_sale WHERE doc_ref = $1', [ref]))[0]?.accounting_status;

describe('P4-2 giao chứng từ (đầu Kế toán giả)', () => {
  it('chưa nối Kế toán: bán 201, không xếp hàng, đơn giữ not_configured', async () => {
    const s = await A.sell();
    expect(s.status).toBe(201);
    await pump(A.tenant);
    expect(await deliveries(A.tenant)).toEqual([]);
    expect(await saleStatus(s.ref)).toBe('not_configured');
  });

  it('Kế toán tắt: bán vẫn 201, việc nằm chờ; bật lại thì tới đúng một lần', async () => {
    const off = await new FakeKetoan().start();
    await off.stop(); // cổng vừa đóng: không ai nghe
    await connect(A.tenant, off.url, KEY);
    const s = await A.sell();
    expect(s.status).toBe(201);
    await pump(A.tenant);
    expect(await deliver(A.tenant)).toMatchObject({ sent: 1 });
    expect(await deliveryOf(A.tenant, s.ref)).toMatchObject({ status: 'rejected_retryable', next_step: 'send', sent_count: 1 });
    await connect(A.tenant, fake.url, KEY);
    await skipWait(A.tenant);
    await deliver(A.tenant);
    expect(await deliveryOf(A.tenant, s.ref)).toMatchObject({ status: 'posted', next_step: 'none', sent_count: 2 });
    expect(await saleStatus(s.ref)).toBe('posted');
    expect(fake.created.get(`${s.ref}@1`)).toBe(1);
    await pump(A.tenant); await skipWait(A.tenant);
    expect(await deliver(A.tenant)).toMatchObject({ sent: 0 });
  });

  it('outbox giao lặp cùng sự kiện ⇒ vẫn một dòng hàng đợi', async () => {
    const s = await A.sell();
    await pump(A.tenant);
    await q(`UPDATE event_deliveries SET status = 'pending', next_at = now(), consumed_at = NULL, done_at = NULL WHERE consumer = 'kiot.accounting-queue' AND event_id IN (SELECT id FROM event_outbox WHERE subject = $1)`, [s.ref]);
    await pump(A.tenant);
    expect((await deliveries(A.tenant)).filter((d) => d.doc_ref === s.ref)).toHaveLength(1);
    await deliver(A.tenant);
  });

  const CASES: [Fault, string][] = [['chet-sau', 'unknown_timeout'], ['500-sau', 'rejected_retryable'], ['cut', 'unknown_timeout'], ['cham', 'unknown_timeout'], ['thieu-dong', 'unknown_timeout'], ['429', 'rejected_retryable']];
  it.each(CASES)('%s: chưa bao giờ thành posted khi chưa hỏi lại; gửi lại cùng khoá, cùng phiên bản, cùng nội dung', async (fault, status) => {
    const s = await A.sell();
    await pump(A.tenant);
    fake.faults = [fault];
    await quick(A.tenant);
    expect(await deliveryOf(A.tenant, s.ref)).toMatchObject({ status, next_step: 'send' });
    // danh mục đổi giữa hai lần gửi: bản gửi lại vẫn là bản đã đóng băng
    await q('UPDATE kiot_quay SET chi_nhanh = $2 WHERE tenant_id = $1', [A.tenant, 'KHAC']);
    for (let i = 0; i < 3; i++) { await skipWait(A.tenant); await deliver(A.tenant); }
    await q('UPDATE kiot_quay SET chi_nhanh = $2 WHERE tenant_id = $1', [A.tenant, '00000']);
    expect(await deliveryOf(A.tenant, s.ref)).toMatchObject({ status: 'posted', next_step: 'none' });
    expect(fake.created.get(`${s.ref}@1`)).toBe(1);
    expect(fake.bodies.get(`${s.ref}@1`)?.size).toBe(1);
  });

  it('409 cho cả lô: gửi lẻ, chỉ chứng từ đó bị chặn và không tự gửi lại', async () => {
    const [x, y] = [await A.sell(), await A.sell()];
    await pump(A.tenant);
    fake.poison.add(x.ref);
    await deliver(A.tenant);
    expect(fake.batchSizes).toEqual([2, 1, 1]);
    expect(await deliveryOf(A.tenant, x.ref)).toMatchObject({ status: 'rejected_blocked', next_step: 'none', code: 'VALIDATION_ERROR' });
    expect(await deliveryOf(A.tenant, y.ref)).toMatchObject({ status: 'posted' });
    const z = await A.sell();
    await pump(A.tenant);
    fake.faults = ['409'];
    await deliver(A.tenant);
    expect(await deliveryOf(A.tenant, z.ref)).toMatchObject({ status: 'rejected_blocked', next_step: 'none', code: 'CONFLICT' });
    await skipWait(A.tenant);
    expect(await deliver(A.tenant)).toMatchObject({ sent: 0 });
  });

  it('chờ duyệt: giữ pending, tra lại tới khi Kế toán ghi sổ', async () => {
    const s = await A.sell();
    await pump(A.tenant);
    fake.faults = ['cho-duyet'];
    await deliver(A.tenant);
    expect(await deliveryOf(A.tenant, s.ref)).toMatchObject({ status: 'pending', next_step: 'lookup' });
    await skipWait(A.tenant); await deliver(A.tenant);
    expect(await deliveryOf(A.tenant, s.ref)).toMatchObject({ status: 'pending' });
    fake.docs.get(s.ref)!.status = 'posted';
    await skipWait(A.tenant); await deliver(A.tenant);
    expect(await deliveryOf(A.tenant, s.ref)).toMatchObject({ status: 'posted', next_step: 'none', sent_count: 1 });
  });

  it('bán ghi nợ: chỉ gửi tiền đã thu, công nợ mở trên khách; đơn ghi nợ không bị PV3 chặn', async () => {
    await env.req('PUT', '/api/v1/kiot/cai-dat/ban-hang', A.key, { sell_on_credit: true, reason: 'thử P4-2' });
    const s = await A.sell('2', { payments: [{ method: 'TM', amount: '100000' }], debt: '116000', partner_name: 'Khách thử', partner_phone: '0909000001' });
    expect(s.status).toBe(201);
    await pump(A.tenant); await deliver(A.tenant);
    const d = await deliveryOf(A.tenant, s.ref);
    expect(d).toMatchObject({ status: 'posted', payload: { totals: { total: 216000 }, partner: { code: '0909000001', name: 'Khách thử' }, payments: [{ methodCode: 'TM', amount: 100000 }] } });
  });

  it('hai worker cùng lúc: mỗi chứng từ một worker; worker chết giữa chừng ⇒ worker khác gửi lại cùng bản, kết quả của worker cũ bị bỏ', async () => {
    const refs: string[] = [];
    for (let i = 0; i < 6; i++) refs.push((await A.sell()).ref);
    await pump(A.tenant);
    const r = await Promise.all([deliver(A.tenant), deliver(A.tenant), deliver(A.tenant)]);
    expect(r.reduce((n, x) => n + x.sent, 0)).toBe(6);
    for (const ref of refs) expect([fake.created.get(`${ref}@1`), (await deliveryOf(A.tenant, ref))?.sent_count]).toEqual([1, 1]);

    const s = await A.sell();
    await pump(A.tenant);
    fake.faults = ['cham'];
    const old = deliver(A.tenant); // worker cũ đang treo ở mạng
    await vi.waitFor(async () => expect(fake.docs.has(s.ref)).toBe(true));
    await q(`UPDATE kiot_accounting_delivery SET lease_until = now() - interval '1 second', next_at = now() WHERE doc_ref = $1`, [s.ref]);
    await deliver(A.tenant); // worker mới: đầu kia trả unchanged ⇒ phải tra
    expect(await deliveryOf(A.tenant, s.ref)).toMatchObject({ status: 'unknown_timeout', next_step: 'lookup', code: 'UNCHANGED' });
    expect(await old).toMatchObject({ lost: 1 });
    await skipWait(A.tenant); await deliver(A.tenant);
    expect(await deliveryOf(A.tenant, s.ref)).toMatchObject({ status: 'posted' });
    expect([fake.created.get(`${s.ref}@1`), fake.bodies.get(`${s.ref}@1`)?.size]).toEqual([1, 1]);
  });

  it('phiếu trả chỉ gửi sau khi đơn gốc đã tới Kế toán', async () => {
    const s = await A.sell('2');
    const back = await A.giveBack(s.no, '1');
    await pump(A.tenant); await pump(A.tenant);
    fake.faults = ['500-truoc'];
    await deliver(A.tenant);
    expect(await deliveryOf(A.tenant, back)).toMatchObject({ status: 'queued', sent_count: 0 });
    for (let i = 0; i < 2; i++) { await skipWait(A.tenant); await deliver(A.tenant); }
    expect(await deliveryOf(A.tenant, s.ref)).toMatchObject({ status: 'posted' });
    expect(await deliveryOf(A.tenant, back)).toMatchObject({ status: 'posted', doc_type: 'sale_return' });
  });

});
