// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// @bizcity-layer app
// [2026-12-27 11:43 AM Johnny Chu - Chu Hoàng Anh] P4-2 — giao chứng từ sang Kế toán: PostgreSQL thật, HTTP thật, đầu kia GIẢ (gia-lap/ke-toan-gia.ts).
//   ngắt mạch từng cửa hàng; 401 tạm dừng; khoá API không lộ; cắt chuyển xét lúc gửi; ràng buộc CSDL và RLS.
import { randomBytes } from 'node:crypto';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { FakeKetoan } from './gia-lap/ke-toan-gia.js';
import { connect, deliveries, deliveryOf, openShops, pump, q, skipWait, type Shop } from './gia-lap/cua-hang.js';

const KEY = `kt_bi_mat_${randomBytes(12).toString('hex')}`;
const BASE = 1_300_000 + (Date.now() % 9000) * 4;
let env: Awaited<ReturnType<typeof openShops>>;
let fake: FakeKetoan;
let A: Shop, B: Shop, C: Shop;
let deliver: typeof import('../src/ke-toan/gui.js').deliverShop;

beforeAll(async () => {
  (await import('@bizcity/platform/core/secrets')).useSecretsMasterKey(randomBytes(32).toString('hex'));
  env = await openShops('kiotn', [BASE, BASE + 1, BASE + 2]);
  [A, B, C] = env.shops as [Shop, Shop, Shop];
  deliver = (await import('../src/ke-toan/gui.js')).deliverShop;
  fake = await new FakeKetoan().start();
  for (const s of [A, B]) await connect(s.tenant, fake.url, KEY);
});
afterAll(async () => { await env?.server.close(); await fake?.stop(); });
beforeEach(async () => { fake.reset(); });
afterEach(() => { vi.restoreAllMocks(); });

const moveTo = async (s: Shop, from: string, to: string, facts?: object) =>
  expect((await env.req('PUT', '/api/v1/kiot/cai-dat/cat-chuyen', s.key, { from, to, reason: 'thử P4-2', ...(facts ? { facts } : {}) })).statusCode).toBe(200);

describe('P4-2 giao chứng từ theo cửa hàng (đầu Kế toán giả)', () => {
  it('ngắt mạch theo cửa hàng: hỏng 3 lần thì ngừng gọi, cửa hàng khác vẫn gửi; mở lại thử một chứng từ', async () => {
    for (let i = 0; i < 3; i++) await A.sell();
    await pump(A.tenant);
    fake.faults = ['500-truoc', '500-truoc', '500-truoc'];
    for (let i = 0; i < 3; i++) { await skipWait(A.tenant); await deliver(A.tenant); }
    await skipWait(A.tenant, { breaker: false });
    const n = fake.posts;
    expect(await deliver(A.tenant)).toMatchObject({ sent: 0 });
    expect(fake.posts).toBe(n);
    const { dueShops } = await import('../src/ke-toan/hang-doi.js');
    const { db } = await import('@bizcity/platform/db/client');
    const { acrossShops, DUE_WORK } = await import('../src/moi-cua-hang.js');
    // [2026-12-29 05:02 AM Johnny Chu - Chu Hoàng Anh] CORE-0.9.18 — hỏi mọi cửa hàng như vòng nền
    const due = () => acrossShops(DUE_WORK, (tx) => dueShops(tx, 10_000));
    expect(await due()).not.toContain(A.tenant);
    const b = await B.sell();
    await pump(B.tenant);
    expect(await due()).toContain(B.tenant);
    await deliver(B.tenant);
    expect(await deliveryOf(B.tenant, b.ref)).toMatchObject({ status: 'posted' });
    await skipWait(A.tenant);
    fake.batchSizes = [];
    await deliver(A.tenant); await deliver(A.tenant);
    expect(fake.batchSizes).toEqual([1, 2]);
  });

  it('401: tạm dừng cửa hàng, chứng từ vẫn chờ; khoá API không nằm trong lỗi, log hay CSDL dạng rõ', async () => {
    const lines: string[] = [];
    for (const m of ['log', 'info', 'warn', 'error', 'debug'] as const) vi.spyOn(console, m).mockImplementation((...a) => { lines.push(a.map(String).join(' ')); });
    for (const o of [process.stdout, process.stderr]) vi.spyOn(o, 'write').mockImplementation(((x: unknown) => { lines.push(String(x)); return true; }) as never);
    const s = await A.sell();
    await pump(A.tenant);
    fake.faults = ['401'];
    await deliver(A.tenant);
    vi.restoreAllMocks();
    expect(await deliveryOf(A.tenant, s.ref)).toMatchObject({ status: 'queued', next_step: 'send', code: 'UNAUTHORIZED' });
    const [shop] = await q<{ paused_at: Date | null; pause_reason: string }>('SELECT * FROM kiot_accounting_shop WHERE tenant_id = $1', [A.tenant]);
    expect(shop?.paused_at).not.toBeNull();
    expect(shop?.pause_reason).toContain('***');
    expect(fake.keys).toContain(KEY); // khoá có đi đúng vào header
    const dump = JSON.stringify([shop, await deliveries(A.tenant), await q('SELECT to_jsonb(t)::text AS t FROM tenant_secrets t WHERE tenant_id = $1', [A.tenant]), await q('SELECT data FROM event_outbox WHERE tenant_id = $1', [A.tenant]), lines]);
    expect(dump).not.toContain(KEY);
    expect(dump).not.toContain(Buffer.from(KEY).toString('base64').slice(0, 24));
    expect(dump).not.toContain(Buffer.from(KEY).toString('hex'));
    await skipWait(A.tenant);
    const n = fake.posts;
    await deliver(A.tenant);
    expect(fake.posts).toBe(n);
    await connect(A.tenant, fake.url, KEY); // lưu lại kết nối ⇒ chạy tiếp
    await skipWait(A.tenant); await deliver(A.tenant);
    expect(await deliveryOf(A.tenant, s.ref)).toMatchObject({ status: 'posted' });
  });

  it('cắt chuyển xét LÚC GỬI: đơn bán khi native, gửi khi rollback ⇒ giữ lại, không gửi bù khi quay lại', async () => {
    await connect(C.tenant, fake.url, KEY);
    const s = await C.sell();
    await pump(C.tenant);
    expect(await deliveryOf(C.tenant, s.ref)).toMatchObject({ status: 'queued', ledger: 'post' });
    await moveTo(C, 'native', 'legacy');
    await deliver(C.tenant);
    expect(await deliveryOf(C.tenant, s.ref)).toMatchObject({ status: 'not_configured', ledger: 'hold', next_step: 'none', code: 'CUTOVER_NO_POST', sent_count: 0 });
    await moveTo(C, 'legacy', 'shadow');
    const sh = await C.sell();
    expect(sh.status).toBe(201);
    const back = await C.giveBack(sh.no, '1');
    await pump(C.tenant); await pump(C.tenant);
    expect(await deliveryOf(C.tenant, sh.ref)).toMatchObject({ ledger: 'hold', next_step: 'none' });
    expect(await deliveryOf(C.tenant, back)).toMatchObject({ ledger: 'hold', code: 'ORIGINAL_ON_HOLD' });
    await skipWait(C.tenant); await deliver(C.tenant);
    for (const ref of [s.ref, sh.ref, back]) expect(fake.docs.has(ref)).toBe(false);
  });

  it('đổi hàng: đơn gốc → phiếu trả → đơn mới đối trừ, đúng thứ tự; phiếu trả không ở sổ thì đơn đổi chờ người, không gửi thiếu đối trừ', async () => {
    const s = await B.sell();
    const x = await B.exchange(s.no, '1', '2');
    for (let i = 0; i < 3; i++) await pump(B.tenant);
    for (let i = 0; i < 3; i++) { await skipWait(B.tenant); await deliver(B.tenant); }
    for (const ref of [s.ref, x.ret, x.sale]) expect(await deliveryOf(B.tenant, ref)).toMatchObject({ status: 'posted' });
    expect([...fake.docs.keys()].filter((k) => [s.ref, x.ret, x.sale].includes(k))).toEqual([s.ref, x.ret, x.sale]);
    expect((await deliveryOf(B.tenant, x.sale))?.payload).toMatchObject({ offsets: [{ docKey: x.ret, amount: 108000 }], payments: [{ methodCode: 'TM', amount: 108000 }] });
    expect((await deliveryOf(B.tenant, x.ret))?.payload).toMatchObject({ payments: [] });

    const old = await B.sell();
    await q('DELETE FROM event_outbox WHERE subject = $1', [old.ref]); // như đơn bán trước khi nối Kế toán
    const y = await B.exchange(old.no, '1', '2');
    for (let i = 0; i < 3; i++) await pump(B.tenant);
    await skipWait(B.tenant); await deliver(B.tenant);
    expect(await deliveryOf(B.tenant, y.ret)).toMatchObject({ ledger: 'hold', code: 'ORIGINAL_NOT_IN_LEDGER' });
    expect(await deliveryOf(B.tenant, y.sale)).toMatchObject({ ledger: 'post', status: 'rejected_blocked', next_step: 'none', code: 'OFFSET_NOT_IN_LEDGER' });
    expect(fake.docs.has(y.sale)).toBe(false);
  });

  it('CSDL tự giữ: nội dung đã gửi không đổi được; dòng hold không bật gửi được; cửa hàng này không thấy hàng đợi cửa hàng khác', async () => {
    const sent = (await deliveries(A.tenant)).find((d) => d.sent_count > 0)!;
    await expect(q(`UPDATE kiot_accounting_delivery SET payload = '{}'::jsonb, payload_hash = 'x' WHERE id = $1`, [sent.id])).rejects.toThrow(/không được đổi/);
    const held = (await deliveries(C.tenant)).find((d) => d.ledger === 'hold')!;
    await expect(q(`UPDATE kiot_accounting_delivery SET next_step = 'send' WHERE id = $1`, [held.id])).rejects.toThrow(/kiot_accounting_delivery_hold/);
    const { db } = await import('@bizcity/platform/db/client');
    const { sql } = await import('kysely');
    const { withRequestContext } = await import('@bizcity/platform/core/request-context');
    for (const table of ['kiot_accounting_delivery', 'kiot_accounting_shop']) {
      const { rows } = await withRequestContext({ requestId: 't', correlationId: 't', tenantId: B.tenant }, () => db.transaction().execute((tx) => sql<{ tenant_id: string }>`SELECT DISTINCT tenant_id::text FROM ${sql.table(table)}`.execute(tx)));
      expect(rows.map((r) => r.tenant_id)).toEqual([B.tenant]);
    }
  });
});
