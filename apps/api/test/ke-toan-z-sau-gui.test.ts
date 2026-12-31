// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 03:02 PM Johnny Chu - Chu Hoàng Anh] P4-3Z — quà 0đ chuyển sang bill Z SAU khi đơn đã gửi: Kế toán nhận phiên bản kế tiếp của cùng chứng từ. PostgreSQL và HTTP thật, đầu Kế toán GIẢ.
import { randomBytes } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { FakeKetoan } from './gia-lap/ke-toan-gia.js';
import { connect, deliveries, openShops, pump, q, skipWait, type Shop } from './gia-lap/cua-hang.js';

let env: Awaited<ReturnType<typeof openShops>>, fake: FakeKetoan, A: Shop;
let deliver: typeof import('../src/ke-toan/gui.js').deliverShop;
beforeAll(async () => {
  (await import('@bizcity/platform/core/secrets')).useSecretsMasterKey(randomBytes(32).toString('hex'));
  env = await openShops('kiotzs', [1_760_000 + (Date.now() % 9000)]);
  [A] = env.shops as [Shop];
  deliver = (await import('../src/ke-toan/gui.js')).deliverShop;
  fake = await new FakeKetoan().start();
  await connect(A.tenant, fake.url, 'kt_z_sau_gui_00000');
});
afterAll(async () => { await env?.server.close(); await fake?.stop(); });
beforeEach(() => fake.reset());

const sync = async () => { await pump(A.tenant); await skipWait(A.tenant); await deliver(A.tenant); };
const rows = async (ref: string) => (await deliveries(A.tenant)).filter((d) => d.doc_ref === ref);
const shown = async (ref: string) => (await q<{ s: string }>('SELECT accounting_status AS s FROM kiot_sale WHERE tenant_id = $1 AND doc_ref = $2', [A.tenant, ref]))[0]!.s;
const gift = (line_key: string) => ({ line_key, item_id: A.item, qty: '1', is_gift: true, manual_reason: 'Khách quen' });
const sell = () => A.sell('1', { lines: [{ line_key: '1', item_id: A.item, qty: '1' }, gift('q1'), gift('q2')], payments: [{ method: 'TM', amount: '108000' }] });
const move = async (ref: string, line: string) => { const r = await env.req('POST', `/api/v1/kiot/ban-hang/${ref}/dong/${line}/bill-z`, A.key, {}); expect(r.statusCode, r.body).toBeLessThan(300); };
const brief = async (ref: string) => (await rows(ref)).map((d) => [d.version, d.status, d.code, d.sent_count]);
const moveTo = async (s: Shop, from: string, to: string, facts?: object) =>
  expect((await env.req('PUT', '/api/v1/kiot/cai-dat/cat-chuyen', s.key, { from, to, reason: 'thử P4-2', ...(facts ? { facts } : {}) })).statusCode).toBe(200);

describe('chuyển sang bill Z sau khi đơn đã gửi', () => {
  it('đơn đã vào sổ: bản kế tiếp cùng docKey thêm mã dòng, tiền và dòng không đổi; giao lặp không sinh bản nữa; chuyển tiếp dòng khác thì thêm một bản', async () => {
    const s = await sell();
    await sync();
    expect(await brief(s.ref)).toEqual([[1, 'posted', '', 1]]);
    await move(s.ref, 'q1');
    await pump(A.tenant);
    expect(await brief(s.ref)).toEqual([[1, 'cancelled', 'SUPERSEDED', 1], [2, 'queued', '', 0]]);
    expect(await shown(s.ref)).toBe('queued');
    await sync(); await move(s.ref, 'q1'); await sync(); await sync();
    const [v1, v2, ...more] = await rows(s.ref);
    expect(more).toEqual([]);
    expect(v1!.payload).not.toHaveProperty('extra.zLines');
    expect(v2).toMatchObject({ status: 'posted', sent_count: 1 });
    expect(v2!.payload).toEqual({ ...v1!.payload, version: 2, extra: { ...(v1!.payload as { extra: object }).extra, zLines: ['q1'] } });
    expect(await shown(s.ref)).toBe('posted');
    // outbox giao lại sự kiện đã xử lý, sau khi bản 2 đã vào sổ
    const again = await q("UPDATE event_deliveries d SET status = 'pending', next_at = now() - interval '1 second', done_at = NULL, consumed_at = NULL FROM event_outbox o WHERE o.id = d.event_id AND d.consumer = 'kiot.accounting-queue' AND o.tenant_id = $1 AND o.subject = $2 AND o.type = 'kiot.sale.line-moved-to-z' RETURNING d.event_id", [A.tenant, s.ref]);
    expect(again.length).toBe(1);
    await sync();
    expect((await rows(s.ref)).length).toBe(2);
    await move(s.ref, 'q2'); await sync();
    expect((await rows(s.ref)).map((d) => [d.version, d.status])).toEqual([[1, 'cancelled'], [2, 'cancelled'], [3, 'posted']]);
    expect((await rows(s.ref))[2]!.payload).toMatchObject({ extra: { zLines: ['q1', 'q2'] } });
    expect(fake.docs.get(s.ref)).toMatchObject({ version: 3, status: 'posted', total: 108000 });
    expect([1, 2, 3].map((v) => fake.created.get(`${s.ref}@${v}`))).toEqual([1, 1, 1]);
  });

  it('chuyển hai dòng trước lượt gửi: chỉ một bản kế tiếp mang cả hai; phiếu trả chờ bản đó rồi vẫn đi', async () => {
    const s = await sell();
    await sync();
    await move(s.ref, 'q1'); await move(s.ref, 'q2');
    const r = await env.req('POST', '/api/v1/kiot/tra-hang', A.key, { quay: A.quay, refund_method: 'TM', reason: 'Khách đổi ý', sale_no: s.no, lines: ['1', 'q1', 'q2'].map((line_key) => ({ line_key, qty: '1' })) });
    expect(r.statusCode, r.body).toBe(201);
    const ret = String(r.json().data.return_id);
    await sync(); await sync();
    expect((await rows(s.ref)).map((d) => [d.version, d.status])).toEqual([[1, 'cancelled'], [2, 'posted']]);
    expect(fake.docs.get(s.ref)).toMatchObject({ version: 2 });
    expect((await rows(s.ref))[1]!.payload).toMatchObject({ extra: { zLines: ['q1', 'q2'] } });
    expect(fake.docs.get(ret)).toMatchObject({ status: 'posted' });
    expect((await rows(ret))[0]!.payload).toMatchObject({ extra: { zLines: ['q1', 'q2'] } });
  });

  it('bản cũ đang trên đường gửi thì trả lời của nó không chốt đè bản mới; Kế toán giữ bản mới', async () => {
    const s = await sell();
    await pump(A.tenant); await skipWait(A.tenant);
    const g = fake.holdNext(), run = deliver(A.tenant);
    await g.arrived;
    await move(s.ref, 'q1'); await pump(A.tenant);
    g.release();
    expect(await run).toMatchObject({ sent: 1, lost: 1 });
    expect(await brief(s.ref)).toEqual([[1, 'cancelled', 'SUPERSEDED', 1], [2, 'queued', '', 0]]);
    expect(await shown(s.ref)).toBe('queued');
    await sync();
    expect(fake.docs.get(s.ref)).toMatchObject({ version: 2, status: 'posted' });
    expect(await shown(s.ref)).toBe('posted');
  });

  it('worker mới nhận việc, chưa gửi: thu lại việc, bản đầu tiên đã đúng nên không có bản thừa', async () => {
    const s = await sell();
    await pump(A.tenant);
    await q("UPDATE kiot_accounting_delivery SET status = 'sending', lease_token = gen_random_uuid(), lease_until = now() + interval '5 minutes' WHERE tenant_id = $1 AND doc_ref = $2", [A.tenant, s.ref]);
    await move(s.ref, 'q1'); await sync();
    expect(await brief(s.ref)).toEqual([[1, 'posted', '', 1]]);
    expect((await rows(s.ref))[0]!.payload).toMatchObject({ extra: { zLines: ['q1'] } });
  });

  it('không xếp bản mới: bản đang chờ người sửa, cửa hàng đã trả quyền ghi sổ cho hệ khác', async () => {
    const h = await sell();
    await sync();
    fake.unknownBranch = '00000';
    const s = await sell();
    await sync();
    expect((await rows(s.ref)).map((d) => d.status)).toEqual(['rejected_blocked']);
    await move(s.ref, 'q1'); await pump(A.tenant);
    expect((await rows(s.ref)).length).toBe(1);
    fake.reset();
    await moveTo(A, 'native', 'legacy');
    await move(h.ref, 'q1'); await pump(A.tenant);
    expect((await rows(h.ref)).map((d) => [d.version, d.status])).toEqual([[1, 'posted']]);
  });
});
